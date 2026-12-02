mod preview;

use std::alloc::{alloc, dealloc, Layout};
use std::io::Cursor;
use std::slice;

type Point = [f64; 2];

#[derive(Debug, PartialEq)]
struct Summary {
    valid: u32,
    qualifying: u32,
    sum: f64,
}

fn contains(point: Point, polygon: &[Point]) -> bool {
    let [x, y] = point;
    if !x.is_finite() || !y.is_finite() || polygon.len() < 3 {
        return false;
    }
    let mut inside = false;
    let mut previous = polygon[polygon.len() - 1];
    for &[bx, by] in polygon {
        let [ax, ay] = previous;
        previous = [bx, by];
        let dx = bx - ax;
        let dy = by - ay;
        let scale = dx.abs().max(dy.abs());
        let epsilon = 1e-6;
        if scale > 0.0
            && ((x - ax) * dy - (y - ay) * dx).abs() <= epsilon * scale
            && x >= ax.min(bx) - epsilon
            && x <= ax.max(bx) + epsilon
            && y >= ay.min(by) - epsilon
            && y <= ay.max(by) + epsilon
        {
            return true;
        }
        if (ay > y) != (by > y) && x < ax + dx * (y - ay) / dy {
            inside = !inside;
        }
    }
    inside
}

fn summarize(scores: &[f32], centers: &[Point], polygon: &[Point], cutoff: f64) -> Summary {
    let mut result = Summary {
        valid: 0,
        qualifying: 0,
        sum: 0.0,
    };
    for (&score, &center) in scores.iter().zip(centers) {
        if score.is_finite() && contains(center, polygon) {
            result.valid += 1;
            result.qualifying += u32::from(f64::from(score) >= cutoff);
            result.sum += f64::from(score);
        }
    }
    result
}

// Cells at or above the cutoff are hatched: diagonal stripes at the full colour
// over a lighter tint, so the ramp beneath stays readable. The period divides the
// 256-pixel tile size so stripes continue across tile edges.
const HATCH_PERIOD: usize = 8;

const HATCH_WIDTH: usize = 2;

const TINT_ALPHA_DIVISOR: u8 = 3;

fn threshold_mask(scores: &[f32], width: usize, cutoff: f64, color: [u8; 4]) -> Vec<u8> {
    let width = width.max(1);
    let tint = [color[0], color[1], color[2], color[3] / TINT_ALPHA_DIVISOR];
    let mut mask = vec![0; scores.len() * 4];
    for (index, (&score, pixel)) in scores.iter().zip(mask.chunks_exact_mut(4)).enumerate() {
        if score.is_finite() && f64::from(score) >= cutoff {
            let stripe = (index % width + index / width) % HATCH_PERIOD < HATCH_WIDTH;
            pixel.copy_from_slice(if stripe { &color } else { &tint });
        }
    }
    mask
}

fn encode_mask(
    scores: &[f32],
    cutoff: f64,
    dimensions: [u32; 2],
    color: [u8; 4],
    output: &mut [u8],
) -> Result<usize, png::EncodingError> {
    let mut target = Cursor::new(output);
    {
        let mut encoder = png::Encoder::new(&mut target, dimensions[0], dimensions[1]);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        encoder.set_compression(png::Compression::Fast);
        let mut writer = encoder.write_header()?;
        writer.write_image_data(&threshold_mask(
            scores,
            dimensions[0] as usize,
            cutoff,
            color,
        ))?;
        writer.finish()?;
    }
    Ok(target.position() as usize)
}

// The worker owns these allocations for the duration of one synchronous call.
#[no_mangle]
pub extern "C" fn raster_allocate(bytes: usize) -> *mut u8 {
    let Ok(layout) = Layout::from_size_align(bytes.max(1), 8) else {
        return std::ptr::null_mut();
    };
    unsafe { alloc(layout) }
}

#[no_mangle]
pub unsafe extern "C" fn raster_release(pointer: *mut u8, bytes: usize) {
    dealloc(pointer, Layout::from_size_align(bytes.max(1), 8).unwrap());
}

#[no_mangle]
pub unsafe extern "C" fn raster_summarize(
    scores: *const f32,
    centers: *const Point,
    count: usize,
    polygon: *const Point,
    vertices: usize,
    cutoff: f64,
    output: *mut f64,
) {
    let result = summarize(
        slice::from_raw_parts(scores, count),
        slice::from_raw_parts(centers, count),
        slice::from_raw_parts(polygon, vertices),
        cutoff,
    );
    slice::from_raw_parts_mut(output, 3).copy_from_slice(&[
        f64::from(result.valid),
        f64::from(result.qualifying),
        result.sum,
    ]);
}

#[no_mangle]
pub unsafe extern "C" fn raster_mask(
    scores: *const f32,
    width: u32,
    height: u32,
    cutoff: f64,
    color: u32,
    output: *mut u8,
    capacity: usize,
) -> usize {
    encode_mask(
        slice::from_raw_parts(scores, (width * height) as usize),
        cutoff,
        [width, height],
        color.to_le_bytes(),
        slice::from_raw_parts_mut(output, capacity),
    )
    .unwrap_or(0)
}

#[no_mangle]
pub unsafe extern "C" fn raster_preview(
    input: *const u8,
    length: usize,
    output: *mut u8,
    capacity: usize,
) -> usize {
    preview::decode(
        slice::from_raw_parts(input, length),
        slice::from_raw_parts_mut(output, capacity),
    )
    .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inclusive_cutoff_and_polygon_edges_with_missing_cells() {
        let polygon = [[0.0, 0.0], [4.0, 0.0], [4.0, 4.0], [2.0, 2.0], [0.0, 4.0]];
        let centers = [[0.0, 0.0], [3.0, 3.0], [2.0, 3.0], [1.0, 1.0], [-1.0, 2.0]];
        let scores = [0.5, 0.25, 1.0, f32::NAN, 1.0];
        assert_eq!(
            summarize(&scores, &centers, &polygon, 0.5),
            Summary {
                valid: 2,
                qualifying: 1,
                sum: 0.75
            }
        );
        assert_eq!(
            threshold_mask(&[0.5, f32::NAN, 0.0], 3, 0.5, [1, 2, 3, 4]),
            [1, 2, 3, 4, 0, 0, 0, 0, 0, 0, 0, 0]
        );
    }

    #[test]
    fn qualifying_cells_alternate_between_stripe_and_tint() {
        assert_eq!(
            threshold_mask(&[1.0, 1.0, 1.0, 1.0], 4, 0.5, [9, 8, 7, 180]),
            [9, 8, 7, 180, 9, 8, 7, 180, 9, 8, 7, 60, 9, 8, 7, 60]
        );
        // The next row starts one step further along the diagonal.
        assert_eq!(threshold_mask(&[1.0, 1.0], 1, 0.5, [9, 8, 7, 180])[4..], [9, 8, 7, 180]);
    }
}
