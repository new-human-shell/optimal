# Optimal

An offline Android editor for a single-layer Jacquard fabric with one warp and one weft yarn color. The included Ice Plum repeat and the line-art study are examples. The default brief is a 70 × 460 cm cotton baby wrap. All dimensions, yarn descriptions and weave assignments are provisional until reviewed by a mill.

## Use

1. In **Design**, choose **Open image** for a PNG, JPEG, WebP, a browser-renderable SVG, an 8-bit indexed TIFF, a 1-bit BMP draft or an Optimal project. For a generated image, request a flat, straight-on, seamless pattern on a plain background, with solid regions and no folds, simulated cloth texture, labels or mockup. For a paper drawing, use even lighting and crop away page edges.
2. Use **Reduce colors** for color art, **Ink on paper** for outlines, or **Three tones** for shading. Adjust cutoffs and remove small marks. Preview a tile, a mirrored tile or separated motifs. Staggered arrangements use even row counts. Use **Details** for finished-product and fiber targets.
3. In **Draw**, select a region. The pen and fill wrap around the edges. Pinch to zoom and use Move to pan. Tap the four squares to inspect the joins. Set the repeat dimensions under **Weave** separately from finished product dimensions.
4. In **Weave**, assign a preset or edit a binding for each region. A region is a weave selection. Only the two yarn colors in the yarn settings affect the thread preview. Select the grid count button for mill-specific ends, picks, physical size and the float warning threshold. The app measures floats across the repeat boundary. The maximum count is a design check. No material or finished-product performance is inferred.
5. **Inspect** shows each crossing. The front has end 1 on the left, pick 1 at the bottom and black for warp up. Back view mirrors accordingly. Flip lifts changes individual crossings. Project files keep these edits. Changing grid counts or transforming the layout clears them. Save an editable copy before trying alternatives.
6. **Export** lets you save a .optimal project, individual files, or a ZIP for the weaving technician. The ZIP includes a bilingual English/Chinese review sheet. Extract the ZIP before opening mill-sheet.html to display its images. The design and thread map are distinct indexed TIFFs. The lift BMP already includes the manual changes. SVG is included if the contour complexity permits. A mill must approve the yarns, density, finishing, selvedges, production controls and loom-specific format. This app does not generate a machine-specific production card. Keep untested samples out of infant use.

Imports are flattened to editable regions. Keep the original art separately. The long edge is limited to 1,800 pixels during photographic separation and up to 3,000 pixels at layout. Native project files accept up to 9 million indexed artwork pixels, 8 regions and 12 million crossings. Large jobs can need considerable memory. The app has no Internet permission. The most recent project is autosaved locally. Uninstalling removes that draft. Export a copy through Android's document picker.

## Build and test

Use JDK 17+, Android SDK platform and build tools 35 or newer, Node.js 18+, Python 3 and zip. From the optimal directory run the following commands.

```sh
for test in engine project trace pack; do node tests/$test.cjs; done
bash tests/export-buffer.sh
bash build.sh
```

A local build uses a local signing identity and cannot replace a build signed by the distribution service. The private build workflow runs the mobile browser test with Playwright and Chrome. The emulator smoke test is opt-in after the first release using the commit tag [emulator]. It verifies Ice Plum and Inspect inside the installed Android app. The publisher signs the release independently.

To release, use the optimal-release artifact of a successful build. Copy only the sealed optimal.cms and release.json into .github/optimal/ on the website repository's deploy/optimal branch. Verify the matching version, package, signer and download hashes reported there. Keep the editable source and test artifacts in this private repository.
