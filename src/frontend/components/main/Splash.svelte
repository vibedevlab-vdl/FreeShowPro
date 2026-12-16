<script lang="ts">
    import { onMount } from "svelte"
    import { activePopup, activeProject, projects, projectView, quickSearchActive, showRecentlyUsedProjects, shows, special, version } from "../../stores"
    import { history } from "../helpers/history"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import Link from "../inputs/Link.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Center from "../system/Center.svelte"
    import { getVOTD } from "./votd"

    // Official Vibe Dev Lab GitHub profile URL
    const VIBE_DEV_LAB_GITHUB_URL = "https://github.com/vibedevlab-vdl"
    const UPSTREAM_FREESHOW_GITHUB_URL = "https://github.com/ChurchApps/FreeShow"

    function createProject() {
        // if opened project is empty go to project list (to reduce confusion)
        if ($projects[$activeProject || ""]?.shows?.length === 0) {
            activeProject.set(null)
            projectView.set(true)
        }

        history({ id: "UPDATE", location: { page: "show", id: "project" } })

        showRecentlyUsedProjects.set(false)
    }

    let links: string[] = []
    function extractLinksAndCleanText(text: string) {
        links = []

        // extract and remove links from <a> tags
        const textWithoutATags = text.replace(/<a\s[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>.*?<\/a>/gi, (_match, url) => {
            links.push(url)
            return ""
        })
        // extract and remove raw links from plain text
        const finalText = textWithoutATags.replace(/https?:\/\/[^\s<>"']+/gi, (url) => {
            links.push(url)
            return ""
        })

        return finalText.replaceAll("\n", "<br>").replace(/\s+/g, " ").trim()
    }

    let votd: string = ""
    onMount(async () => {
        if ($special.splashText) return
        votd = await getVOTD()
    })
</script>

<Center class="context #splash">
    <div class="splash-lockup">
        <img class="splash-logo" src="./assets/freeshowpro-logo.svg" alt="FreeShowPro Logo" draggable={false} />
        <div class="splash-wordmark-stack">
            <div class="splash-wordmark-row">
                <h1 class="splash-brand">FreeShow</h1>
                <span class="splash-pro-pill">PRO</span>
            </div>
            <p class="splash-tagline">PROFESSIONAL PRESENTATION PLATFORM</p>
        </div>
    </div>
    <p class="splash-version">v{$version}</p>
    <p class="splash-credit">
        <span>Developed by</span>
        <Link url={VIBE_DEV_LAB_GITHUB_URL}>Vibe Dev Lab (@vibedevlab-vdl)</Link>
        <span>· Built on open-source</span>
        <Link url={UPSTREAM_FREESHOW_GITHUB_URL}>FreeShow</Link>
    </p>
    {#if $special.splashText}
        <p style="padding-top: 30px">
            {@html extractLinksAndCleanText($special.splashText)}
            <span class="links" style="display: flex;flex-direction: column;align-items: center;">
                {#each links as link}
                    <Link url={link}>
                        {link.replace(/^(https?:\/\/)/, "")}
                        <Icon id="launch" white />
                    </Link>
                {/each}
            </span>
        </p>
    {:else if Object.keys($shows).length < 20}
        <!-- shows up for new users (can be found in "About" menu) -->
        <p style="padding-top: 30px">
            <Link url="https://freeshow.app/docs">
                <T id="main.docs" />
                <Icon id="launch" white />
            </Link>
        </p>
    {:else if votd}
        <p class="votd" style="padding-top: 30px" data-title="Verse of the Day [votd.org]">
            <Link url="https://votd.org/">
                {votd}
            </Link>
        </p>
    {/if}

    <span style="padding-top: 30px" class="buttons">
        <MaterialButton icon="search" title="main.quick_search" on:click={() => quickSearchActive.set(true)}>
            <T id="main.quick_search" />
        </MaterialButton>
        <MaterialButton icon="project" title="tooltip.project" on:click={createProject}>
            <T id="new.project" />
        </MaterialButton>
        <MaterialButton
            icon="add"
            title="tooltip.show"
            on:click={(e) => {
                if (e.detail.ctrl) {
                    history({ id: "UPDATE", newData: { remember: { project: $activeProject } }, location: { page: "show", id: "show" } })
                } else activePopup.set("show")
            }}
        >
            <T id="new.show" />
        </MaterialButton>
    </span>
</Center>

<style>
    .splash-lockup {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 20px;
        flex-wrap: wrap;
        margin-bottom: 10px;
    }

    .splash-logo {
        width: 96px;
        height: 96px;
        object-fit: contain;
        flex-shrink: 0;
        filter: drop-shadow(0 8px 20px rgba(56, 189, 248, 0.22));
    }

    .splash-wordmark-stack {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 6px;
    }

    .splash-wordmark-row {
        display: flex;
        align-items: center;
        gap: 14px;
    }

    h1.splash-brand {
        font-size: 3.4em;
        line-height: 1;
        overflow: initial;
        letter-spacing: -0.03em;
        color: var(--text);
        font-weight: 800;
    }

    .splash-pro-pill {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 7px 18px;
        border-radius: 999px;
        background: linear-gradient(135deg, #38bdf8 0%, #3b82f6 52%, #1d4ed8 100%);
        color: #ffffff;
        font-size: 1.35em;
        font-weight: 800;
        letter-spacing: 0.06em;
        line-height: 1;
        box-shadow: 0 6px 18px rgba(59, 130, 246, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.3);
    }

    .splash-tagline {
        font-size: 0.78em;
        font-weight: 600;
        letter-spacing: 0.16em;
        color: #94a3b8;
        text-transform: uppercase;
    }

    .splash-version {
        opacity: 0.72;
        letter-spacing: 0.04em;
        font-size: 0.9em;
    }

    .splash-credit {
        margin-top: 6px;
        display: inline-flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 5px;
        font-size: 0.8em;
        opacity: 0.65;
    }

    .splash-credit :global(a) {
        color: #7dd3fc;
        opacity: 0.95;
        text-decoration: none;
    }

    .splash-credit :global(a:hover) {
        text-decoration: underline;
    }

    p {
        overflow: initial;
    }

    .buttons {
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    .buttons :global(button) {
        justify-content: start;
        padding: 8px 12px;
    }

    .votd {
        padding: 0 10px;
        max-width: 580px;
        white-space: normal;
        text-align: left;
        font-style: italic;
        font-size: 0.9em;
    }
    .votd :global(a) {
        text-decoration: none;
    }

    @media screen and (max-height: 500px) {
        .splash-logo {
            width: 68px;
            height: 68px;
        }
        h1.splash-brand {
            font-size: 2.4em;
        }
        .splash-pro-pill {
            font-size: 1em;
            padding: 5px 13px;
        }
    }
    @media screen and (max-height: 400px) {
        .splash-logo {
            width: 52px;
            height: 52px;
        }
        h1.splash-brand {
            font-size: 1.9em;
        }
        .splash-pro-pill {
            font-size: 0.85em;
            padding: 4px 10px;
        }
        .splash-tagline {
            font-size: 0.65em;
        }
    }
    @media screen and (max-width: 800px) {
        .splash-logo {
            width: 64px;
            height: 64px;
        }
        h1.splash-brand {
            font-size: 2.1em;
        }
        .splash-pro-pill {
            font-size: 0.92em;
            padding: 4px 12px;
        }
    }
</style>
