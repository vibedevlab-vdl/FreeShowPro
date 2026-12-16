<script lang="ts">
    import { activePopup, version } from "../../../stores"
    import T from "../../helpers/T.svelte"
    import Link from "../../inputs/Link.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    // Official Vibe Dev Lab GitHub profile URL
    const VIBE_DEV_LAB_GITHUB_URL = "https://github.com/vibedevlab-vdl"
    const UPSTREAM_FREESHOW_GITHUB_URL = "https://github.com/ChurchApps/FreeShow"

    const assets: { name: string; url: string; title?: string }[] = [
        { name: "CMG Sans (Custom font)", url: "https://www.churchmotiongraphics.com/cmg-sans/" },
        { name: "Google Fonts (Icons)", url: "https://fonts.google.com/icons/" },
        { name: "Icons8 (Icons)", url: "https://icons8.com/" },
        { name: "Pixabay (Web Images)", url: "https://pixabay.com/" },
        { name: "Unsplash (Web Images)", url: "https://unsplash.com/" },
        { name: "Electron (Cross-platform desktop apps)", url: "https://www.electronjs.org/" },
        { name: "Svelte (DOM framework)", url: "https://svelte.dev/" },
        { name: "Rollup (Module bundler)", url: "https://rollupjs.org/" },
        { name: "Socket.io (LAN connections)", url: "https://socket.io/" },
        { name: "Express (Web framework)", url: "https://expressjs.com/" },
        { name: "NDI® SDK (IP-streaming)", url: "https://ndi.video/", title: "NDI® is a registered trademark of Vizrt NDI AB." },
        { name: "Blackmagic Design® (Local output)", url: "https://www.blackmagicdesign.com/", title: "Blackmagic Design is a registered trademark of Blackmagic Design Pty. Ltd." },
        { name: "CAPTION.Ninja (Live captions)", url: "https://caption.ninja/" },
        { name: "Google Translate (Localization)", url: "https://translate.google.com/" }
    ]
</script>

<div style="text-align: center;">
    <div class="logo">
        <img class="brand-logo" src="./assets/freeshowpro-logo.svg" alt="FreeShowPro Logo" draggable={false} />
        <div class="brand-stack">
            <div class="wordmark-row">
                <h1 class="wordmark-text">FreeShow</h1>
                <span class="pro-pill">PRO</span>
            </div>
            <p class="brand-tagline">PROFESSIONAL PRESENTATION PLATFORM</p>
        </div>
    </div>

    <p style="font-size: 0.85em;margin-top: 8px;">
        <span style="opacity: 0.8;">v{$version}</span>
        <MaterialButton variant="outlined" style="margin-left: 5px;display: inline-flex;min-height: 0;padding: 0 5px;vertical-align: baseline;" on:click={() => activePopup.set("update_manager")} white>
            <T id="about.check_updates" />
        </MaterialButton>
    </p>
</div>

<div class="attribution-card">
    <div class="attribution-row">
        <span class="attribution-label">Developer</span>
        <span class="attribution-value">
            <strong>Vibe Dev Lab</strong> · <Link url={VIBE_DEV_LAB_GITHUB_URL}>{VIBE_DEV_LAB_GITHUB_URL.replace(/^https?:\/\//, "")}</Link>
        </span>
    </div>
    <p class="origin-note">
        <strong>FreeShowPro v{$version} (Vibe Dev Lab)</strong> is developed and expanded from the original open-source
        <Link url={UPSTREAM_FREESHOW_GITHUB_URL}>FreeShow</Link> project by
        <Link url="https://churchapps.org/">ChurchApps</Link> / Kristoffer Vassbø under the <strong>GPL-3.0</strong> license.
        All upstream FreeShow credits and open-source terms remain respected.
    </p>
</div>

<hr />

<div class="main">
    <div class="text">
        <div>
            • FreeShowPro Developer (Vibe Dev Lab):
            <Link url={VIBE_DEV_LAB_GITHUB_URL}>GitHub (@vibedevlab-vdl)</Link>
        </div>
        <div>
            • <T id="about.more" /> (Upstream FreeShow):
            <Link url="https://churchapps.org/">ChurchApps</Link>
        </div>
        <div>
            • <T id="about.report" />
            <Link url="https://github.com/ChurchApps/FreeShow/issues">Upstream FreeShow Issues</Link>
        </div>
        <div>
            • <T id="about.translate" />
            <Link url="https://app.transifex.com/nettbiter/freeshow/">Transifex</Link>
        </div>
        <div>
            • <T id="about.support" />!
            <Link url="https://churchapps.org/partner#give">churchapps.org/partner</Link>
        </div>
    </div>

    <hr />

    <div>
        <h5><T id="about.assets" /></h5>

        <div class="links">
            {#each assets as asset}
                <span data-title={asset.title}>• <Link url={asset.url}>{asset.name}</Link></span>
            {/each}
        </div>
    </div>

    <div class="credits-footer">
        <div>FreeShowPro v{$version} (Vibe Dev Lab) · Developed by <Link url={VIBE_DEV_LAB_GITHUB_URL}>Vibe Dev Lab (@vibedevlab-vdl)</Link></div>
        <div>Original FreeShow <T id="about.made" /> Kristoffer Vassbø (2021) · ChurchApps (GPL-3.0)</div>
    </div>
</div>

<style>
    .main {
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    .logo {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0px 10px;
        width: 100%;
        gap: 14px;
    }

    .brand-logo {
        width: 58px;
        height: 58px;
        object-fit: contain;
        flex-shrink: 0;
    }

    .brand-stack {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
    }

    .wordmark-row {
        display: flex;
        align-items: center;
        gap: 9px;
    }

    .wordmark-text {
        color: var(--text);
        font-size: 1.9em;
        font-weight: 800;
        line-height: 1;
        letter-spacing: -0.03em;
        overflow: visible;
    }

    .pro-pill {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 4px 11px;
        border-radius: 999px;
        background: linear-gradient(135deg, #38bdf8 0%, #3b82f6 52%, #1d4ed8 100%);
        color: #ffffff;
        font-size: 0.82em;
        font-weight: 800;
        letter-spacing: 0.06em;
        line-height: 1;
        box-shadow: 0 3px 10px rgba(59, 130, 246, 0.36);
    }

    .brand-tagline {
        font-size: 0.62em;
        font-weight: 600;
        color: #94a3b8;
        letter-spacing: 0.13em;
        text-transform: uppercase;
    }

    .attribution-card {
        margin-top: 18px;
        padding: 12px 14px;
        border-radius: 8px;
        background-color: var(--primary-darker);
        border: 1px solid rgba(56, 189, 248, 0.25);
        display: flex;
        flex-direction: column;
        gap: 8px;
        text-align: left;
    }

    .attribution-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        font-size: 0.88em;
    }

    .attribution-label {
        font-size: 0.74em;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        padding: 2px 7px;
        border-radius: 4px;
        background: rgba(59, 130, 246, 0.22);
        color: #7dd3fc;
    }

    .attribution-value {
        color: var(--text);
    }

    .origin-note {
        font-size: 0.82em;
        line-height: 1.45;
        color: rgba(232, 238, 247, 0.8);
        white-space: normal;
        overflow: visible;
    }

    .attribution-card :global(a) {
        color: #7dd3fc;
        opacity: 0.95;
        text-decoration: underline;
    }

    h5 {
        color: var(--text);
        text-transform: uppercase;
        font-size: 0.9em;
        margin-bottom: 5px;
    }

    hr {
        border: none;
        height: 2px;
        margin: 22px 0;
        background-color: var(--primary-lighter);
    }

    .links {
        display: flex;
        flex-direction: column;
        gap: 3px;

        font-size: 0.9em;
    }

    .links :global(a) {
        opacity: 0.9;
        text-decoration: none;
    }

    .credits-footer {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
        text-align: center;
        font-size: 0.74em;
        opacity: 0.65;
        margin-top: 14px;
    }
</style>
