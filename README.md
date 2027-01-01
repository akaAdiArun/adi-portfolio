<a href="https://akaadiarun.github.io/adi-portfolio/"><img src="docs/images/adi-cover.webp" alt="Call me Adi. Software developer in Victoria, BC. Open Adi Portfolio." width="100%"></a>

<p align="center">
  <strong><a href="https://akaadiarun.github.io/adi-portfolio/">Live portfolio</a></strong>
  · <a href="https://www.linkedin.com/in/adithyakrishnaa/">LinkedIn</a>
  · <a href="mailto:adithyakrishna10000@gmail.com">Email me</a>
</p>

I’m **Adithyakrishna Arunkumar**. I studied computer science and business at the University of Victoria. I build websites, apps, and the systems behind them.

Near the end of [my portfolio](https://akaadiarun.github.io/adi-portfolio/), seven words drift together as you scroll. I love getting a detail like that just right. I care just as much about the things you can’t see, like making sure your journal entry survives a lost connection.

## Selected work

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://akaadiarun.github.io/adi-portfolio/projects/matchline/"><img src="docs/images/matchline-card.webp" alt="Matchline flags a short delivery during invoice review" width="100%"></a>
      <h3><a href="https://akaadiarun.github.io/adi-portfolio/projects/matchline/">Matchline</a></h3>
      <p>Billed for 100 units but only received 60? Matchline uses AI to read invoices and flags mismatches with orders and deliveries.</p>
      <a href="https://akaadiarun.github.io/matchline/demo/">Demo</a> · <a href="https://github.com/akaAdiArun/matchline">Code</a>
    </td>
    <td width="50%" valign="top">
      <a href="https://akaadiarun.github.io/adi-portfolio/projects/particles/"><img src="docs/images/particles-card.webp" alt="Particles reading progress and journal controls, illustrated with sample data" width="100%"></a>
      <h3><a href="https://akaadiarun.github.io/adi-portfolio/projects/particles/">Particles</a></h3>
      <p>Share a book without sharing every thought. Keep a private journal, write with your group, and sync offline notes.</p>
      <a href="https://particles-club.pages.dev/">Visit the website</a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://akaadiarun.github.io/adi-portfolio/projects/rushboard/"><img src="docs/images/rushboard-card.webp" alt="RushBoard separates orders in progress from those ready for pickup" width="100%"></a>
      <h3><a href="https://akaadiarun.github.io/adi-portfolio/projects/rushboard/">RushBoard</a></h3>
      <p>A burger and fries go to separate stations. Even if the cashier has to hit Send twice, the kitchen gets one ticket.</p>
      <a href="https://akaadiarun.github.io/rushboard/">Demo</a> · <a href="https://github.com/akaAdiArun/rushboard">Code</a>
    </td>
    <td width="50%" valign="top">
      <a href="https://akaadiarun.github.io/adi-portfolio/projects/push-vs-pull/"><img src="docs/images/push-vs-pull-card.webp" alt="Two rings of eight peers comparing push and pull updates" width="100%"></a>
      <h3><a href="https://akaadiarun.github.io/adi-portfolio/projects/push-vs-pull/">Push vs Pull</a></h3>
      <p>Our UVic team ran 160 experiments to see how quickly peers could share updates and how much data it took.</p>
      <a href="https://github.com/Rahilyw/csc466-push-vs-pull">Team research</a>
    </td>
  </tr>
</table>

## Behind the windows

On the [homepage](https://akaadiarun.github.io/adi-portfolio/), pick a ring and follow it from one window to the next. They all look into the same 3D scene. The windows slide on desktop and stay still on mobile.

[![Adi Portfolio homepage with glass, silver and cobalt rings moving behind geometric windows](docs/images/portfolio.webp)](https://akaadiarun.github.io/adi-portfolio/)

## Let’s turn good ideas into working software.

I’m looking for an entry-level role in software development or business analysis. If you’re building something and want to talk through how it could work, [send me a note](mailto:adithyakrishna10000@gmail.com) or [find me on LinkedIn](https://www.linkedin.com/in/adithyakrishnaa/).

---

<details>
<summary><strong>How the portfolio works</strong></summary>

- **Pages.** Next.js exports the homepage and four case studies as static HTML. React and TypeScript power the interactive layers. The [app shell](src/pages/_app.tsx) keeps the navigation and canvases mounted between routes.
- **Floating objects.** [Three.js, React Three Fiber and Rapier](src/components/Scene.tsx) move the rings and glass in zero gravity. [GLSL shaders](src/components/studio.ts) draw the reflections, refraction and charcoal waves. The [windows](src/components/panes.ts) mask a single scene.
- **Living type.** The [atmosphere compositor](src/components/introSky.ts) uses a shared clock and viewport coordinates for the greeting, lettering, 3D scene and contact section. The [fluid cursor](src/components/Fluid.tsx) uses WebGL 2 to simulate velocity and dye on separate grids.
- **Motion and access.** [GSAP, ScrollTrigger and Lenis](src/components/Motion.tsx) coordinate the scroll animations. [Page transitions](src/components/TransitionLink.tsx) keep the destination visible as the frame expands. The [responsive layout](src/styles/global.css) supports touch, keyboard navigation, reduced motion and a static fallback for the 3D scene.
- **Visitor clock.** The [clock](src/components/visitor.ts) requests an approximate location and time zone from [GeoJS](https://www.geojs.io/docs/v1/endpoints/geo/) after the intro. GeoJS receives the visitor’s public IP. The site keeps the display fields in memory and falls back to the device time zone if the lookup fails.

</details>

<details>
<summary><strong>Run it locally and test a production build</strong></summary>

Use Node.js 24 and npm.

```sh
git clone https://github.com/akaAdiArun/adi-portfolio.git
cd adi-portfolio
npm ci
npm run dev
```

Open [localhost:3000/adi-portfolio](http://localhost:3000/adi-portfolio/). The profile and project descriptions live in [src/content.ts](src/content.ts). Keep public assets in [public](public) and use `asset()` to include the repository prefix.

Stop the development server before building. The [Playwright tests](tests) use an installed copy of Google Chrome locally and start their own preview server.

```sh
npm run lint
npm run build
npm run typecheck
npm test
node scripts/verify-export.mjs
npm run preview
```

Open the [production preview](http://127.0.0.1:4173/adi-portfolio/). The [export check](scripts/verify-export.mjs) verifies the files, assets, links and metadata in `out/`.

</details>

<details>
<summary><strong>Publish with GitHub Pages</strong></summary>

1. The [export configuration](next.config.mjs) uses trailing slashes and the base path `/adi-portfolio`. Select **GitHub Actions** in **Settings → Pages** and allow `main` in the `github-pages` environment.
2. The repository owner can open [Owner-authorized portfolio release](.github/workflows/pages.yml) in Actions, select **Run workflow** on `main` and enter the full commit SHA. A push alone leaves the live site unchanged.
3. The workflow runs production checks and verifies the branch tip before publishing `out/`. Check the live homepage and reload each project URL after deployment.
4. To roll back, restore the last working source in a new commit and run the workflow with its SHA.

</details>

[MIT license](LICENSE) · [Third-party notices](public/THIRD-PARTY.txt) · [Inter](public/Inter-LICENSE.txt) · [GSAP](https://gsap.com/standard-license/)

The MIT license covers the portfolio source. The portrait, personal branding, project screenshots and third-party materials retain their respective rights.
