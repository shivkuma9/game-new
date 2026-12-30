# Chrono Breach

A compact, atmospheric 2D temporal puzzle-adventure game built for the **OpenAI Game Builders Challenge**.

## Concept
You are a courier trapped inside the malfunctioning **Astral Research Facility (Sector 09)**. Choose from 3 specialized Couriers, record your movements, and deploy **Echo Ghosts** to replay your past actions in real time—cooperating with yourself to hold pressure plates, flip toggle switches, block laser beams and plasma fire, stun Hunter-Bots, and escape across **12 handcrafted sectors**.

## Key Features
- **3 Playable Couriers with Unique Powers:**
  - **SPECTRE (Cyan):** *Overclocked Anchor* (+1 extra Echo Charge on Echo sectors)
  - **VOLT (Gold):** *Hyper-Dash* (+20% movement speed & 0.4s Phase Dash cooldown)
  - **AEGIS (Emerald):** *Phase Armor* (1-hit Energy Shield per sector)
- **Temporal Echo Mechanic:** Record your path and deploy synchronized holographic Echoes (`Space` / `E`).
- **5 Distinct Enemy Types:** Patrol Drones, taunting **Troll-Bots**, chasing **Hunter-Bots** (stunnable by Echoes), **Plasma Shooters**, and teleporting **Phase-Blinkers**.
- **Overdrive (Rage Mode):** Optional 2× score mode with faster enemies and a Sector Collapse countdown timer.
- **Live Story Sidebar & 6 Holo-Chips:** Continuous story feed alongside the game board, Opening Mission Briefing, custom pixel-art key art, and 6 decryptable Data Logs.
- **12 Handcrafted Sectors** with pushable crates, pressure plates, toggle switches, pulsing/continuous lasers, shock floors, star ratings, and `localStorage` save progression.
- **Procedural Web Audio** synth music & SFX + responsive desktop & mobile touch controls.

## Controls
- **Move:** `WASD` or `Arrow Keys` (or Touch D-Pad on mobile)
- **Phase Dash:** `Shift`
- **Deploy Echo Ghost:** `Space` or `E`
- **Clear Echoes:** `C`
- **Restart Sector:** `R`
- **Pause / Settings:** `P` or `Esc`
- **Mute / Unmute Audio:** `M`

## Running Locally
1. **Direct Open:** Double-click `index.html` to play in any modern browser.
2. **Local Web Server:**
   ```bash
   python -m http.server 8080
   # Open http://localhost:8080
   ```

## Deployment Instructions
- **Netlify Drop:** Drag and drop the `Game` folder onto `https://app.netlify.com/drop` for an instant HTTPS URL.
- **GitHub Pages:** Push to a GitHub repo and enable **Settings → Pages** (`main` / root).
- **itch.io:** Zip `index.html`, `css/`, `js/`, `assets/`, and `README.md` and upload as an HTML5 project.

## Competition Submission Copy
**Title:** Chrono Breach  
**Tagline:** Choose your courier, cooperate with your own temporal echoes, and survive a malfunctioning futuristic research facility.  
**Short Description:**  
> *Chrono Breach* is a 2D pixel-art puzzle-action adventure where your past movements become your greatest ally. Trapped inside the Astral Research Facility, choose between three unique couriers—**Spectre**, **Volt**, or **Aegis**—and navigate 12 escalating sectors. Deploy holographic Echoes of your recorded path to hold pressure plates, block lasers and plasma bolts, and stun chasing Hunter-Bots while outsmarting Troll-Bots and Phase-Blinkers. Features an optional **Overdrive (Rage Mode)** with collapse timers, a live Story Feed with hidden Holo-Chip logs, procedural Web Audio synth music, and full desktop + mobile touch support.
