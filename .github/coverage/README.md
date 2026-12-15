# Fluxgrove authored coverage

With Node 24, install the locked test tools using
`npm ci --ignore-scripts --prefix .github/coverage`, then run
`npm --prefix .github/coverage run report`. The report counts the authored
editor, model, renderer and preview server. Tests use the editor's real event
handlers with fixture DOM and Canvas objects, and make real HTTP requests to a
loopback preview. They do not assert GPU or raster appearance.

Set `FLUXGROVE_COVERAGE_DETAILS` to a writable file path to save detailed
authored counters. Two defensive branches stay in the report: valid
downstream operators are exhaustively handled (the source cannot appear
downstream), and the preview server's second containment test follows the
earlier rejection of dot-leading components and alternate separators.
