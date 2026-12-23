# Optimal 1.2.2

Optimal turns a drawing into a request for a woven sample. The default project is a 70 × 460 cm cotton wrap. The editor and six-step guide run on the phone. All size, yarn and draft choices remain provisional until a mill reviews them.

## Hello World

Start on the Design screen. Choose **Take a photo**, **Choose image**, **Use current design**, **Try a pencil sketch** or **Try Ice Plum**. You can share one picture from another Android app directly into Optimal. Indexed designs and saved projects go straight to the repeat.

1. **Prepare**. Choose Pencil for paper, Fabric for a cloth photograph or Artwork for a digital drawing. Adjust corners straightens the page. Keep a complete motif or tile inside the quadrilateral.
2. **Repeat**. Choose a motif or staggered rows for isolated drawings. For a textile photograph try a straight tile or mirrored edges. Tap Joins to see the seams. Adjust tracing, yarns, project name and finished size. For hand corrections, open the editor, then choose Hello World → Use current design. Your editor draft stays intact until you explicitly replace it.
3. **Weave**. Compare one layer with pocket weave. Each region selects which of two layers appears on top. Leave at least one visible region on each side. With two regions a tap swaps both. Flip the preview to check the reverse.
4. **Threads**. Tap the drawing to follow one crossing. Optimal reads the lift bitmap back and checks every crossing against the draft. Review any long thread runs or missing details with the technician.
5. **Mill files**. Save the ZIP or proceed directly to the email. Save a separate .optimal copy if you want to edit the source. Keep the ZIP for your chosen pocket draft.
6. **Email**. Choose English or Chinese. Review the recipient, text and attachment in your email app. The suggested contact has not confirmed a custom order. Optimal never sends mail or places orders automatically.

The mill ZIP contains a bilingual START-HERE.txt, specs.json, the indexed repeat, front and back previews, a region or layer-exchange TIFF and lift.bmp. It includes body.bmp for whole repeats across the width when within size limits. Up to 6.25 million crossings, draft.ada is an editable [AdaCAD](https://adacad.org/) project. Adapt the artwork for different loom settings instead of rescaling a binary lift plan.

Ice Plum uses a 1,200 × 960 single-layer grid or 2,400 × 1,920 double cloth. Other projects use their own grids. Pocket weave alternates two plain cloths in both directions and uses even pair counts to join the edges. The app records any resampling. Hand edits stay with the single-layer version. Check pocket sizes and ties separately from the combined chart’s float counts. The mill establishes actual yarns, sett, finishing and machine mapping. Check the safety of the finished wrap before carrying a baby.

**Artwork proofs** offers a Morris PNG for [WOVNS](https://www.wovns.com/specs) or a separate Jacquard request ZIP for [EE Exclusives](https://www.ee-exclusives.com/faq/). These services apply their own construction, so order a separate mill sample to test the wrap structure.

## Factory contacts

Open **Hello World → Factories**, the project menu or the mill files screen. Five contacts appear first. **Add more** reveals the other five. **Show fewer** keeps selected extras visible. Select shown adds all visible recipients. Clear all removes every selection. **Copy for Gmail** writes just the selected addresses, separated by commas and spaces. Paste into To, Cc or Bcc in Gmail. Use Bcc to keep addresses private. The picker does not change any email fields or initiate a message. Selections last for the current app session.

Each listing links to the supplier’s own website. Locations are contact locations. Confirm availability, weave, sample minimum and finished-product support. Some businesses supply fabric or coordinate production. The list contains public business contacts only.

## Optional AI

In Prepare, open **Ask AI for help**. For an eligible personal, locally running installation, use **Continue with ChatGPT**, approve in the system browser and return to Optimal. Pick an image-capable model. **Send crop for suggestions** sends a new JPEG of your crop, up to 900 pixels on the long edge, to OpenAI. This may consume plan usage or credits. Review the suggested crop, tracing and yarn colors, then apply or skip. The photo and suggestions stay separate from the loom calculations. For image generation, use **Share crop and prompt**, choose a separate image app and share its result back to Optimal.

Android Internet permission supports the optional native connection. Network loads are blocked inside the editor WebView. The native client uses PKCE and a temporary loopback callback. Android Keystore protects the key used to encrypt local account records. Sign out from the panel and use [Manage usage](https://chatgpt.com/settings/usage) to review access and limits. Review [plan usage eligibility](https://developers.openai.com/siwc/token-sharing-open-source/) before distributing a commercial version.

### Returning from the browser

During sign-in, Android keeps the local callback available with a temporary foreground service. The service starts before the browser opens. It ends after the exchange, cancellation or timeout. The listener accepts a return on this device only and waits up to ten minutes. The optional **Return to Optimal** button opens the app without passing it account data. You can also switch apps manually. The panel shows **ChatGPT connected** once the app verifies and saves the account.

- **Retry sign-in** continues an unfinished registration, including one from 1.2.1, with a fresh browser approval.
- **Enable plan access** requests plan permission for a signed-in account. Model discovery and inference require that permission.
- **Reload models** updates the model list. An unavailable catalog does not discard your account.
- **Copy details** copies a short step and diagnostic category. Never share an approval URL, browser code, password or token when reporting problems.

## Editor

1. In **Design**, choose **Open image** for a PNG, JPEG, WebP, a browser-renderable SVG, an 8-bit indexed TIFF, a 1-bit BMP draft or an Optimal project. For a generated image, request a flat, straight-on, seamless pattern on a plain background, with solid regions and no folds, simulated cloth texture, labels or mockup. For a paper drawing, use even lighting and crop away page edges.
2. Use **Reduce colors** for color art, **Ink on paper** for outlines, or **Three tones** for shading. Adjust cutoffs and remove small marks. Preview a tile, a mirrored tile or separated motifs. Staggered arrangements use even row counts. Use **Details** for finished-product and fiber targets.
3. In **Draw**, select a region. The pen and fill wrap around the edges. Pinch to zoom and use Move to pan. Tap the four squares to inspect the joins. Set the repeat dimensions under **Weave** separately from finished product dimensions.
4. In **Weave**, assign a preset or edit a binding for each region. A region is a weave selection. Only the two yarn colors in the yarn settings affect the thread preview. Select the grid count button for mill-specific ends, picks, physical size and the float warning threshold. The app measures floats across the repeat boundary. The maximum count is a design check. No material or finished-product performance is inferred.
5. **Inspect** shows each crossing. The front has end 1 on the left, pick 1 at the bottom and black for warp up. Back view mirrors accordingly. Flip lifts changes individual crossings. Project files keep these edits. Changing grid counts or transforming the layout clears them. Save an editable copy before trying alternatives.
6. **Export** lets you save a .optimal project, individual files, or a ZIP for the weaving technician. The ZIP includes a bilingual English/Chinese review sheet. Extract the ZIP before opening mill-sheet.html to display its images. The design and thread map are distinct indexed TIFFs. The lift BMP already includes the manual changes. For drafts of up to 6.25 million crossings, the AdaCAD export is available separately and included in the mill ZIP when space permits. SVG is included if the contour complexity permits. A mill must approve the yarns, density, finishing, selvedges, production controls and loom-specific format. This app does not generate a machine-specific production card.

Imports are flattened to editable regions. Keep the original art separately. The long edge is limited to 1,800 pixels during photographic separation and up to 3,000 pixels at layout. Native project files accept up to 9 million indexed artwork pixels, 8 regions and 12 million crossings. Large jobs can need considerable memory. Camera and shared pictures use local temporary storage. HEIC and HEIF depend on Android codec support. The most recent project is autosaved locally. Uninstalling removes that draft. Export a copy through Android's document picker.

## Build and test

Use JDK 17+, Android SDK platform and build tools 35 or newer, Node.js 18+, Python 3 and zip. From the optimal directory run the following commands.

```sh
for test in engine project trace pack adacad sample yard ee photo letter assist; do node tests/$test.cjs; done
bash tests/export-buffer.sh
bash build.sh
```

A local build uses a local signing identity and cannot replace a build signed by the distribution service. The private build workflow runs the mobile browser test with Playwright and Chrome. The emulator smoke test is opt-in after the first release using the commit tag [emulator]. It runs synthetic offline protocol tests, checks the recipient clipboard, traces a pencil sketch, creates a pocket ZIP and stops at the Android chooser. Browser checks include the clipboard contents, email and ZIP fields for custom art, and simulated AI settings. The isolated auth-device.sh test builds a disposable emulator-only package with synthetic responses. It exercises a 19-second background interval, real loopback callback, signature checks, model selection, simulated image suggestions and a full process restart. The published APK contains no fixture or test account. Actual account access and physical cameras require a separate device check. The publisher signs the release independently.

To release, use the optimal-release artifact of a successful build. Copy only the sealed optimal.cms and release.json into .github/optimal/ on the website repository's deploy/optimal branch. Verify the matching version, package, signer and download hashes reported there. Keep the editable source and test artifacts in this private repository.
