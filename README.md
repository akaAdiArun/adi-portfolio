# Adi Portfolio

**[Visit the live portfolio ↗](https://akaadiarun.github.io/adi-portfolio/)** · [Selected work](https://akaadiarun.github.io/adi-portfolio/#work) · [Local development](#local-development) · [Deployment](#deployment)

A statically exported Next.js portfolio with a real-time physics scene, a GPU fluid cursor and four software case studies. The browser renders one continuous 3D world behind a changing grid of windows.

[![Portfolio homepage with floating glass, cobalt and graphite forms visible through modular windows](docs/images/portfolio.webp)](https://akaadiarun.github.io/adi-portfolio/)

| Selected work | Matchline case study |
| --- | --- |
| [![Matchline and Particles in the project grid](docs/images/work.webp)](https://akaadiarun.github.io/adi-portfolio/#work) | [![Matchline case study with invoice review interface](docs/images/matchline.webp)](https://akaadiarun.github.io/adi-portfolio/projects/matchline/) |

## Architecture

The [Pages Router](src/pages) renders HTML for the homepage and each case study at build time. React and TypeScript run the interactive layers after hydration. A shared [app shell](src/pages/_app.tsx) keeps the navigation, fluid canvases and transition controller mounted between routes. The export needs only a static web server.

| Layer | Implementation |
| --- | --- |
| [Project content](src/content.ts) | Typed project records supply route slugs, metadata, links and article sections. |
| [Scene](src/components/Scene.tsx) | Three.js, React Three Fiber and Rapier simulate floating rigid bodies and pointer forces. |
| [Materials](src/components/studio.ts) | GLSL shaders model studio reflections, glass, brushed metal and graphite against animated noise. |
| [Atmosphere](src/components/introSky.ts) | The intro, live text, ring scene and contact section sample one viewport-relative wave field on the document clock. |
| [Windows](src/components/panes.ts) | An SVG luminance mask and the Web Animations API reveal portions of the same moving scene. |
| [Fluid](src/components/Fluid.tsx) | A WebGL 2 solver feeds two transparent compositing layers. |
| [Motion](src/components/Motion.tsx) | GSAP and ScrollTrigger scrub the portrait, word entrances and project artwork against a single Lenis scroll position. A fading edge indicator follows the document’s scroll limit. |
| [Responsive layout](src/styles/global.css) | Fluid typography, a locally hosted variable Inter font and responsive grids adapt to screen width. |
| [Visitor clock](src/components/visitor.ts) | After the intro, the browser contacts [GeoJS](https://www.geojs.io/docs/v1/endpoints/geo/) once per document. GeoJS sees the public IP. The site keeps only the approximate city, country and time zone in memory. If the lookup fails, the clock uses the device time zone. |

### Rendering and physics

The Rapier WebAssembly module advances a zero-gravity world at a fixed 60 Hz physics step. Damped impulses and torque keep each body moving independently. Compound colliders follow the shapes of the rings. A render pass captures the scene without glass so the glass shader can sample the surroundings for refraction, Fresnel reflections and color separation.

One full-size window at a time slides into a randomly chosen adjacent vacancy along the edges. The center stays open. The mask pauses when the stage is offscreen or the document is hidden. Hovering or touching the stage reveals the full scene.

<details>
<summary>View the unmasked WebGL scene</summary>

![The full simulation with reflective rings and refractive glass](docs/images/environment.webp)

</details>

### Fluid simulation

Pointer direction and speed inject momentum into a floating-point velocity field. Each step advects velocity and dye, applies vorticity confinement and measures divergence. Ten Jacobi iterations estimate pressure before projection removes divergence. The dye dissipates and the solver sleeps when idle.

The grid runs at 28% of the CSS viewport resolution, capped at 512 × 330 cells. Two higher-resolution display passes reconstruct the field. A neutral core inverts the underlying pixels while a transparent rim carries the shared cobalt and crimson palette. This keeps text legible as the fluid moves between light and dark regions.

### Closing scene

The [closing section](src/components/Closing.tsx) loads [seven technology symbols](src/components/Symbols.tsx) when it first enters view. A second Rapier world applies gravity and launch impulses to a fixed pool of bodies. Pointer movement redirects nearby symbols. A central collider protects the headline, which uses the same viewport-space charcoal field as the hero and footer. Rendering and physics pause offscreen. With reduced motion or without WebGL, the heading remains ordinary selectable text.

### Loading, navigation and accessibility

The [intro](src/components/Intro.tsx) tracks initialization milestones including font readiness, poster decoding, physics startup and the first rendered frame. A visible-time clock lets a lagging animation catch up. A static scene fallback remains available when WebGL is unavailable.

The [transition controller](src/components/TransitionLink.tsx) contracts the visible page over the shared animated sky. It clears the transform for route measurement and scroll restoration, then expands the destination. The initial counter and greeting run only on document loads. Same-page anchors bypass the transition. Failed and stalled routes can fall back to native navigation. [Scroll coordination](src/components/scroll.ts) records positions by history entry so Back and Forward can restore different visits to the same URL.

The site supports keyboard links, touch navigation and reduced motion. Direct links and reloads work from the exported project directories.

## Local development

Use **Node.js 24** and npm. The repository includes a lockfile and an [MIT license](LICENSE).

```sh
git clone https://github.com/akaAdiArun/adi-portfolio.git
cd adi-portfolio
npm ci
npm run dev
```

Open [the development site](http://localhost:3000/adi-portfolio/). Update the profile and projects in [src/content.ts](src/content.ts). Put public images in [public](public) and resolve them through the shared `asset()` helper so they retain the repository prefix.

### Build and test

```sh
npm run lint
npm run build
npm run typecheck
npm test
node scripts/verify-export.mjs
npm run preview
```

The [local preview](http://127.0.0.1:4173/adi-portfolio/) serves `out/` on loopback. Playwright starts the preview automatically for tests. Local tests use installed Google Chrome. CI installs full Chromium with `npx playwright install --with-deps --no-shell chromium` and runs the same tests with `CI=true`. The full browser compositor is important for the layered WebGL pixel comparisons.

The [test suite](tests) covers slow frames, delayed resources, interrupted navigation, viewport geometry and visibility, offscreen physics suspension, history restoration, mobile layouts, accessibility, WebGL fallbacks and fluid compositing at two pixel densities. The [export check](scripts/verify-export.mjs) verifies local links, metadata, public asset bytes and the artifact file list.

## Deployment

[Next.js configuration](next.config.mjs) sets `output: 'export'`, trailing slashes and the base path `/adi-portfolio`. The [Pages workflow](.github/workflows/pages.yml) publishes `out/` with its project directories, `_next` assets, fonts, WebAssembly and `.nojekyll`.

1. Select **GitHub Actions** in **Settings → Pages** and allow `main` in the `github-pages` environment.
2. Review the commit on `main`. In **Actions → Owner-authorized portfolio release → Run workflow**, select `main` and enter the complete commit SHA. Only a fresh dispatch by the repository owner can publish.
3. The build runs the production checks. The deploy job verifies the Pages source and current branch tip again before publishing. A push alone does not deploy.
4. Open the live site in a fresh session. Check the four project links below, refresh each route and confirm the scene, navigation and history work at the repository prefix.

### Rollback

To roll back a release, restore the last working source tree in a new commit, retain the reviewed Pages workflow and dispatch it for the new SHA. The pre-migration source is preserved at `7161879b9bd5196f52770096129354279e793831` and its published artifact at `ec4b34f0bb171506938804ee98148a75e3c38fbb`. That artifact was built for the previous repository name. To recover that version at the current URL, rebuild the historical application with the `/adi-portfolio/` base, verify its asset URLs and publish the rebuilt output through an owner-authorized workflow. Leave the historical branch unchanged.

## Projects

- [Matchline](https://akaadiarun.github.io/adi-portfolio/projects/matchline/) uses the synthetic benchmark, recorded demo and screenshot from the [Matchline repository](https://github.com/akaAdiArun/matchline).
- [Particles](https://akaadiarun.github.io/adi-portfolio/projects/particles/) links to the [public reading application](https://particles-club.pages.dev/). Its portfolio illustration uses sample data. The application source and user data are separate from this repository.
- [RushBoard](https://akaadiarun.github.io/adi-portfolio/projects/rushboard/) uses the handoff screenshot, station flow and retry semantics documented in the [RushBoard repository](https://github.com/akaAdiArun/rushboard).
- [Push vs Pull](https://akaadiarun.github.io/adi-portfolio/projects/push-vs-pull/) presents collaborative University of Victoria research. The [team repository](https://github.com/Rahilyw/csc466-push-vs-pull) documents the contributors, experiments and results.

## License

The portfolio source is available under the [MIT license](LICENSE). Personal branding, the portrait, project screenshots and third-party materials retain their respective rights. See the [Inter font license](public/Inter-LICENSE.txt), [third-party notices](public/THIRD-PARTY.txt) and [GSAP license](https://gsap.com/standard-license/).
