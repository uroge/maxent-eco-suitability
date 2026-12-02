#!/bin/sh
# Regenerates the GeoTIFF fixtures for the subsetting tests with GDAL:
#   docker run --rm -v "$PWD":/out -w /out --entrypoint sh ecosuitability-analysis-r generate.sh
# The R step runs from the runtime directory, where its packages are installed.
set -eu
cat > values.R <<'R'
values <- matrix(as.numeric(outer(1:40, 1:64, function(row, column) (row * 97 + column * 13) %% 1000 - 300)), 40, 64)
values[5, 7] <- -9999
raster <- terra::rast(nrows = 40, ncols = 64, xmin = 5, xmax = 21, ymin = 40, ymax = 50, crs = "EPSG:4326")
terra::values(raster) <- as.vector(t(values))
terra::writeRaster(raster, "base-int16.tif", datatype = "INT2S", NAflag = -9999, overwrite = TRUE, gdal = "COMPRESS=NONE")
terra::writeRaster(raster / 7, "base-float32.tif", datatype = "FLT4S", NAflag = -9999, overwrite = TRUE, gdal = "COMPRESS=NONE")
R
out=$PWD
(cd /opt/analysis-r && Rscript -e "setwd(\"$out\"); source(\"values.R\")")
strips="-co TILED=NO -co BLOCKYSIZE=4"
gdal_translate -q $strips -co COMPRESS=LZW -co PREDICTOR=2 -mo STATISTICS_MINIMUM=-300 -mo UNITS_NOTE=kept base-int16.tif lzw-predictor-little.tif
gdal_translate -q $strips -co COMPRESS=LZW -co PREDICTOR=2 -co ENDIANNESS=BIG base-int16.tif lzw-predictor-big.tif
gdal_translate -q $strips -co COMPRESS=DEFLATE -co PREDICTOR=3 -co ENDIANNESS=BIG base-float32.tif deflate-float-big.tif
gdal_translate -q $strips -co COMPRESS=DEFLATE base-float32.tif deflate-float-little.tif
gdal_translate -q $strips -co COMPRESS=NONE -co ENDIANNESS=BIG base-int16.tif uncompressed-big.tif
gdal_translate -q $strips -co COMPRESS=NONE base-int16.tif uncompressed-little.tif
gdal_translate -q $strips -co COMPRESS=LZW base-int16.tif with-overviews.tif
gdaladdo -q -r average with-overviews.tif 2 4
gdal_translate -q -co TILED=NO -co BLOCKYSIZE=40 base-int16.tif single-strip.tif
gdal_translate -q -co TILED=YES -co BLOCKXSIZE=16 -co BLOCKYSIZE=16 -co COMPRESS=LZW base-int16.tif tiled.tif
gdal_translate -q $strips -a_srs EPSG:3035 -a_ullr 4000000 3000000 4064000 2960000 base-int16.tif projected.tif
gdalwarp -q -overwrite -ot Int16 $strips -t_srs '+proj=longlat +datum=WGS84 +no_defs' -r near -te 5 40 21 50 -ts 64 40 base-int16.tif unknown-datum.tif
gdal_translate -q $strips -co COMPRESS=LZW -co BIGTIFF=YES base-int16.tif bigtiff.tif
gdal_translate -q -co TILED=YES -co BLOCKXSIZE=16 -co BLOCKYSIZE=16 -co COMPRESS=DEFLATE -co PREDICTOR=2 -co BIGTIFF=YES base-int16.tif tiled-bigtiff.tif
gdal_translate -q -co TILED=YES -co BLOCKXSIZE=16 -co BLOCKYSIZE=16 -co COMPRESS=LZW -co PREDICTOR=3 -co ENDIANNESS=BIG base-float32.tif tiled-float-big.tif
rm -f base-int16.tif base-float32.tif values.R *.aux.xml
