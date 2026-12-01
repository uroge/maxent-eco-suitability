use std::collections::BTreeMap;
use std::io::Cursor;
use tiff::decoder::{ChunkType, Decoder, DecodingResult, Limits};
use tiff::tags::Tag;
use tiff::ColorType;

const MAX_BYTES: usize = 32 * 1024 * 1024;
const MAX_SIDE: u32 = 256;
const HEADER_BYTES: usize = 72;
type FileDecoder<'a> = Decoder<Cursor<&'a [u8]>>;

fn georeference(decoder: &mut FileDecoder, width: u32, height: u32) -> Option<(u32, [f64; 4])> {
    let keys = decoder.get_tag_u16_vec(Tag::GeoKeyDirectoryTag).ok()?;
    let directory = keys.get(..4)?;
    let mut entries = keys
        .get(4..4 + usize::from(directory[3]) * 4)?
        .chunks_exact(4);
    if directory[0] != 1 {
        return None;
    }
    let mut model_type = None;
    let mut geographic = None;
    let mut projected = None;
    let mut offset = 0.0;
    for entry in &mut entries {
        if entry[1] != 0 || entry[2] != 1 {
            continue;
        }
        match (entry[0], entry[3]) {
            (1024, value) => model_type = Some(value),
            (1025, 2) => offset = -0.5,
            (3072, value) => projected = Some(value),
            (2048, value) => geographic = Some(value),
            _ => {}
        }
    }
    let epsg = match model_type {
        Some(1) => projected,
        Some(2 | 3) => geographic,
        None => projected.or(geographic),
        _ => None,
    }
    .filter(|value| (1..=32766).contains(value))
    .map_or(0, u32::from);
    let matrix = match decoder.find_tag(Tag::ModelTransformationTag).ok()? {
        Some(value) => {
            let values = value.into_f64_vec().ok()?;
            if values.len() != 16 || values[12..16] != [0.0, 0.0, 0.0, 1.0] {
                return None;
            }
            [
                values[0], values[1], values[3], values[4], values[5], values[7],
            ]
        }
        None => {
            let scale = decoder.get_tag_f64_vec(Tag::ModelPixelScaleTag).ok()?;
            let tie = decoder.get_tag_f64_vec(Tag::ModelTiepointTag).ok()?;
            let [sx, sy, ..] = scale[..] else { return None };
            let [i, j, _, x, y, _, ..] = tie[..] else {
                return None;
            };
            [sx, 0.0, x - i * sx, 0.0, -sy, y + j * sy]
        }
    };
    let [a, b, c, d, e, f] = matrix;
    let mut bounds = [
        f64::INFINITY,
        f64::INFINITY,
        f64::NEG_INFINITY,
        f64::NEG_INFINITY,
    ];
    for column in [offset, f64::from(width) + offset] {
        for row in [offset, f64::from(height) + offset] {
            let x = a * column + b * row + c;
            let y = d * column + e * row + f;
            if !x.is_finite() || !y.is_finite() {
                return None;
            }
            bounds = [
                bounds[0].min(x),
                bounds[1].min(y),
                bounds[2].max(x),
                bounds[3].max(y),
            ];
        }
    }
    (bounds[0] < bounds[2] && bounds[1] < bounds[3]).then_some((epsg, bounds))
}

fn sample_value(result: &DecodingResult, index: usize) -> Option<f64> {
    match result {
        DecodingResult::U8(values) => values.get(index).map(|&v| f64::from(v)),
        DecodingResult::U16(values) => values.get(index).map(|&v| f64::from(v)),
        DecodingResult::U32(values) => values.get(index).map(|&v| f64::from(v)),
        DecodingResult::U64(values) => values.get(index).map(|&v| v as f64),
        DecodingResult::I8(values) => values.get(index).map(|&v| f64::from(v)),
        DecodingResult::I16(values) => values.get(index).map(|&v| f64::from(v)),
        DecodingResult::I32(values) => values.get(index).map(|&v| f64::from(v)),
        DecodingResult::I64(values) => values.get(index).map(|&v| v as f64),
        DecodingResult::F16(values) => values.get(index).map(|&v| v.to_f64()),
        DecodingResult::F32(values) => values.get(index).map(|&v| f64::from(v)),
        DecodingResult::F64(values) => values.get(index).copied(),
    }
}

fn sample_index(index: u32, source_size: u32, output_size: u32) -> u32 {
    ((2 * u64::from(index) + 1) * u64::from(source_size) / (2 * u64::from(output_size))) as u32
}

fn samples(
    decoder: &mut FileDecoder,
    original: [u32; 2],
    thumbnail: [u32; 2],
    bits_per_sample: u8,
) -> Option<Vec<f64>> {
    let [width, height] = original;
    let [thumb_width, thumb_height] = thumbnail;
    let (chunk_width, chunk_height) = decoder.chunk_dimensions();
    if chunk_width == 0 || chunk_height == 0 {
        return None;
    }
    let columns = width.div_ceil(chunk_width);
    let (chunk_count, tiled) = match decoder.get_chunk_type() {
        ChunkType::Strip => (decoder.strip_count().ok()?, false),
        ChunkType::Tile => (decoder.tile_count().ok()?, true),
    };
    if columns.checked_mul(height.div_ceil(chunk_height))? != chunk_count {
        return None;
    }
    let mut chunks = BTreeMap::<u32, Vec<(u32, u32, usize)>>::new();
    for row in 0..thumb_height {
        let y = sample_index(row, height, thumb_height);
        for column in 0..thumb_width {
            let x = sample_index(column, width, thumb_width);
            let chunk = (y / chunk_height) * columns + x / chunk_width;
            chunks.entry(chunk).or_default().push((
                x % chunk_width,
                y % chunk_height,
                (row * thumb_width + column) as usize,
            ));
        }
    }
    let mut remaining = MAX_BYTES;
    for &index in chunks.keys() {
        let (w, h) = if tiled {
            (chunk_width, chunk_height)
        } else {
            decoder.chunk_data_dimensions(index)
        };
        let row_bytes = (w as usize)
            .checked_mul(usize::from(bits_per_sample))?
            .div_ceil(8);
        remaining = remaining.checked_sub(row_bytes.checked_mul(h as usize)?)?;
    }
    let mut sampled = vec![f64::NAN; (thumb_width * thumb_height) as usize];
    for (index, locations) in chunks {
        let (stride, _) = decoder.chunk_data_dimensions(index);
        let result = decoder.read_chunk(index).ok()?;
        for (x, y, output) in locations {
            sampled[output] = if bits_per_sample < 8 {
                let DecodingResult::U8(bytes) = &result else {
                    return None;
                };
                let bits = usize::from(bits_per_sample);
                let bit = x as usize * bits;
                let row_bytes = (stride as usize * bits).div_ceil(8);
                let byte = bytes.get(y as usize * row_bytes + bit / 8)?;
                f64::from((byte >> (8 - bits - bit % 8)) & ((1 << bits) - 1))
            } else {
                sample_value(&result, y as usize * stride as usize + x as usize)?
            };
        }
    }
    Some(sampled)
}

pub(super) fn decode(input: &[u8], output: &mut [u8]) -> Option<usize> {
    if input.len() > MAX_BYTES {
        return None;
    }
    let mut limits = Limits::default();
    limits.decoding_buffer_size = MAX_BYTES;
    limits.intermediate_buffer_size = MAX_BYTES;
    let mut decoder = Decoder::new(Cursor::new(input)).ok()?.with_limits(limits);
    let (width, height) = decoder.dimensions().ok()?;
    let compression = decoder
        .find_tag_unsigned::<u16>(Tag::Compression)
        .ok()?
        .unwrap_or(1);
    let ColorType::Gray(bits @ (1 | 2 | 4 | 8 | 16 | 32 | 64)) = decoder.colortype().ok()? else {
        return None;
    };
    if width == 0 || height == 0 || !matches!(compression, 1 | 5 | 8 | 32946) {
        return None;
    }
    let (epsg, bounds) = georeference(&mut decoder, width, height)?;
    let largest = u64::from(width.max(height).max(MAX_SIDE));
    let scale = |value: u32| ((u64::from(value) * u64::from(MAX_SIDE) / largest) as u32).max(1);
    let thumb_width = scale(width);
    let thumb_height = scale(height);
    let mut nodata = match decoder.find_tag(Tag::GdalNodata).ok()? {
        Some(value) => value
            .into_string()
            .ok()?
            .trim_matches('\0')
            .trim()
            .parse::<f64>()
            .ok()?,
        None => f64::NAN,
    };
    if bits == 32 && decoder.find_tag_unsigned::<u16>(Tag::SampleFormat).ok()? == Some(3) {
        nodata = f64::from(nodata as f32);
    }
    let sampled = samples(
        &mut decoder,
        [width, height],
        [thumb_width, thumb_height],
        bits,
    )?;
    let is_valid = |value: f64| value.is_finite() && value != nodata;
    let (minimum, maximum) = sampled
        .iter()
        .copied()
        .filter(|value| is_valid(*value))
        .fold((f64::INFINITY, f64::NEG_INFINITY), |(low, high), value| {
            (low.min(value), high.max(value))
        });
    let length = HEADER_BYTES + sampled.len() * 4;
    let output = output.get_mut(..length)?;
    for (index, value) in [width, height, thumb_width, thumb_height, epsg, 0]
        .iter()
        .enumerate()
    {
        output[index * 4..][..4].copy_from_slice(&value.to_le_bytes());
    }
    let (minimum, maximum) = if minimum.is_finite() {
        (minimum, maximum)
    } else {
        (f64::NAN, f64::NAN)
    };
    for (index, value) in bounds.into_iter().chain([minimum, maximum]).enumerate() {
        output[24 + index * 8..][..8].copy_from_slice(&value.to_le_bytes());
    }
    for (value, pixel) in sampled
        .into_iter()
        .zip(output[HEADER_BYTES..].chunks_exact_mut(4))
    {
        if is_valid(value) {
            let shade = if minimum == maximum {
                128
            } else {
                (255.0 * ((value / 2.0 - minimum / 2.0) / (maximum / 2.0 - minimum / 2.0))).round()
                    as u8
            };
            pixel.copy_from_slice(&[shade, shade, shade, 255]);
        } else {
            pixel.fill(0);
        }
    }
    Some(length)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn previews_bundled_elevation() {
        let input = include_bytes!("../../public/example/synthetic-elevation.tif");
        let mut output = vec![0; HEADER_BYTES + 256 * 256 * 4];
        assert_eq!(decode(input, &mut output), Some(HEADER_BYTES + 32 * 32 * 4));
        assert_eq!(u32::from_le_bytes(output[16..20].try_into().unwrap()), 4326);
        assert_eq!(f64::from_le_bytes(output[24..32].try_into().unwrap()), -6.5);
        let min = f64::from_le_bytes(output[56..64].try_into().unwrap());
        let max = f64::from_le_bytes(output[64..72].try_into().unwrap());
        assert!(min.is_finite() && min < max);
        assert_eq!(decode(b"not a TIFF", &mut output), None);
    }

    struct Preview {
        size: [u32; 4],
        epsg: u32,
        values: [f64; 6],
        pixels: Vec<u8>,
    }

    fn preview(input: &[u8]) -> Option<Preview> {
        let mut output = vec![0; HEADER_BYTES + 256 * 256 * 4];
        let length = decode(input, &mut output)?;
        let int = |at: usize| u32::from_le_bytes(output[at..at + 4].try_into().unwrap());
        let float = |at: usize| f64::from_le_bytes(output[at..at + 8].try_into().unwrap());
        Some(Preview {
            size: [int(0), int(4), int(8), int(12)],
            epsg: int(16),
            values: [24, 32, 40, 48, 56, 64].map(float),
            pixels: output[HEADER_BYTES..length].to_vec(),
        })
    }

    #[test]
    fn previews_lzw_with_floating_point_prediction_and_nodata() {
        let result = preview(include_bytes!("../fixtures/lzw-float.tif")).unwrap();
        assert_eq!(result.size, [16, 8, 16, 8]);
        assert_eq!(result.epsg, 4326);
        assert_eq!(result.values, [8.0, 45.0, 12.0, 47.0, 0.5, 63.5]);
        assert_eq!(result.pixels[..8], [0, 0, 0, 0, 0, 0, 0, 255]);
        assert_eq!(result.pixels[result.pixels.len() - 4..], [255; 4]);
    }

    #[test]
    fn previews_tiled_lzw_with_horizontal_prediction() {
        let result = preview(include_bytes!("../fixtures/lzw-tiled.tif")).unwrap();
        assert_eq!(result.size, [32, 32, 32, 32]);
        assert_eq!(result.epsg, 32632);
        assert_eq!(
            result.values,
            [400000.0, 4999040.0, 400960.0, 5000000.0, 0.0, 1270.0]
        );
    }

    #[test]
    fn offsets_pixel_is_point_bounds_by_half_a_cell() {
        let result = preview(include_bytes!("../fixtures/pixel-is-point.tif")).unwrap();
        assert_eq!(result.values, [9.5, 44.5, 13.5, 46.5, 0.0, 7.0]);
    }

    #[test]
    fn rejects_unsupported_oversized_and_damaged_files() {
        assert!(preview(include_bytes!("../fixtures/jpeg.tif")).is_none());
        assert!(preview(include_bytes!("../fixtures/oversized.tif")).is_none());
        assert!(preview(&vec![0; MAX_BYTES + 1]).is_none());
        let valid = include_bytes!("../fixtures/lzw-float.tif");
        for length in 0..valid.len() {
            preview(&valid[..length]);
        }
        for index in 0..valid.len() {
            let mut damaged = valid.to_vec();
            damaged[index] ^= 0xff;
            preview(&damaged);
        }
        assert!(preview(&valid[..valid.len() / 2]).is_none());
    }
}
