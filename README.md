# Liora – Talking Avatar for SillyTavern

Shows **Liora, the Guild Receptionist** as a talking 2D avatar next to your chat. Her mouth moves with the TTS voice, her face follows the mood of each reply, and she blinks and breathes while idle.

![Liora's six expressions](docs/preview.webp)

<table>
  <tr>
    <td><img src="docs/meme-without.webp" alt="Liora turning away" width="320"></td>
    <td><b>Chatting with Liora without the extension</b></td>
  </tr>
  <tr>
    <td><img src="docs/meme-with.webp" alt="Liora smiling and pointing" width="320"></td>
    <td><b>Chatting with Liora WITH the extension</b></td>
  </tr>
</table>
<sub>Meme by CypherCris, from Aelthar Keldor's Discord server.</sub>

This extension is made specifically for the character card [Liora, the Guild Receptionist](https://character-tavern.com/character/aeltharkeldor/liora__the_guild_receptionist) by Aelthar Keldor. You can use it with other characters if you bring your own sprite set (see [Other characters](#other-characters)).

## Features

- **Lip sync with any TTS provider**: syllable-accurate with audio providers (Edge, Kokoro, OpenAI, XTTS, GPT-SoVITS, …), in word rhythm with the "System" voice. Works in Safari too.
- **Six expressions**: neutral, happy, angry, sad, relaxed, surprised. Each reply is classified by SillyTavern's built-in emotion model; its 28 labels are mapped onto the six expressions.
- **Idle life**: random blinking, gentle breathing, soft cross-fades between moods.
- **Placement**: left, center or right, adjustable height.

## Installation

1. In SillyTavern, open **Extensions** (the puzzle icon) → **Install extension**, paste
   `https://github.com/PeterPeet/st-liora-avatar`
   and confirm.
   Alternatively, copy this folder to `SillyTavern/data/default-user/extensions/st-liora-avatar`.
2. Reload SillyTavern. **Liora – Talking Avatar** appears in the extension settings.
3. Load the [Liora character card](https://character-tavern.com/character/aeltharkeldor/liora__the_guild_receptionist) and start a chat. She appears at the bottom right.
4. Optional but recommended: turn on **TTS** (Extensions → TTS), pick a voice and assign it to Liora. Without TTS she shows emotions and blinks, but her mouth stays closed.

### Settings

| Setting | Meaning |
| --- | --- |
| Only for character | Show the avatar only for this character name (default: `Liora`). Empty = every chat. |
| Detect emotion via | *own classification* (recommended) classifies every reply. *Character Expressions* uses the `{{lastExpression}}` macro instead, e.g. if you prefer LLM-based classification there. |
| Sprite set | Folder under `sprites/` (default: `liora`) or a full path. |
| Height, Position | Size in percent of the window height; left, center or right. |

### Known conflicts

- **Extension-VRM** (the VRM avatar extension) breaks this extension's expression changes, even while VRM is switched off in its own settings. Uninstall it, or remove it from the extensions folder, if you use this extension.
- **Character Expressions** can run at the same time, but its own sprite image would show a second figure. Hide its image or don't give Liora sprites there.
- Like other avatar extensions, this one listens to SillyTavern's TTS playback. Another extension that intercepts TTS audio may stop the mouth from moving.

### Troubleshooting

Open the browser console and use:

- `lioraAvatar.lastLabel()`: the last emotion SillyTavern detected
- `lioraAvatar.tts.status()`: lip sync state for audio providers (element found, playing, loudness curve available, current level)
- `lioraAvatar.speech.speaking`: whether the "System" voice is speaking
- `lioraAvatar.avatar()?.emotions`: the loaded sprite emotions

After updating the extension, reload with a hard refresh (Cmd+Shift+R / Ctrl+Shift+R) so the browser doesn't keep the old version.

## Other characters

A sprite set is a folder with `manifest.json` and one image per emotion and eye/mouth state, e.g. `happy_eyes-open_mouth-closed.webp`. All images must line up exactly; only the face changes. Liora's set was generated with ChatGPT and aligned with a separate sprite tool that is not part of this repository. Put your own set under `sprites/<name>/` (use `sprites/liora/manifest.json` as a template) and enter the name in the settings.

## How it works

- **Emotion**: every new, swiped or edited character reply is sent to SillyTavern's `/api/extra/classify` endpoint (the local emotion model "Character Expressions" also uses). The extension does this itself because Character Expressions only classifies when a character has sprites there.
- **Mouth, audio providers**: when SillyTavern prepares a TTS sentence (`TTS_AUDIO_READY`), the extension computes a loudness curve from it. During playback it reads the curve at the current position. The audio itself is never touched, which is why this works in Safari, where live audio analysis is blocked without a click.
- **Mouth, System voice**: the operating system speaks directly, so the extension uses the browser's "is speaking" state and a syllable rhythm.

## Building from source

The TypeScript sources are in `src/`; `index.js` and `style.css` are build output and committed so SillyTavern can load the folder directly.

```bash
npm install
npm run build
```

## Credits

- **Liora** and the original idea: **Aelthar Keldor**, author of the character card [Liora, the Guild Receptionist](https://character-tavern.com/character/aeltharkeldor/liora__the_guild_receptionist), which inspired this extension. More of his work: [Character Tavern profile](https://character-tavern.com/author/aeltharkeldor) · [Patreon](https://www.patreon.com/cw/AeltharKeldor)
- **Sprites**: generated with ChatGPT based on Liora's character art, then aligned and cut out with this project's sprite tool. The character and her design belong to Aelthar Keldor; please don't reuse the sprites outside this extension.
- **Meme** at the top: CypherCris, from Aelthar Keldor's Discord server.
- **Extension**: Peter Hauer, with Claude (Anthropic).

## License

The **code** of this extension is licensed under the [GNU Affero General Public License v3.0 or later](LICENSE), the same license as SillyTavern.

The **sprites** in `sprites/liora/` and the **images** in `docs/` are **not** covered by the AGPL. Liora, her name and her design belong to Aelthar Keldor; the meme images (`docs/meme-*.webp`) are by CypherCris. They are included for this extension only; see [sprites/liora/NOTICE.md](sprites/liora/NOTICE.md).
