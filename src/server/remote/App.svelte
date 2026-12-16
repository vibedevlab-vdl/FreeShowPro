<script lang="ts">
    import Center from "../common/components/Center.svelte"
    import Error from "../common/components/Error.svelte"
    import Auth from "./components/Auth.svelte"
    import Main from "./components/Main.svelte"
    import { translate } from "./util/helpers"
    import { initSocket } from "./util/socket"
    import { dictionary, errors, isConnected, password } from "./util/stores"

    initSocket()

    // test API actions
    // send("API:get_playlists")
</script>

<Error errors={$errors} />

{#if $isConnected}
    <Main />
{:else if $password.required}
    <Auth />
{:else}
    <Center>
        <div class="boot-brand">
            <img class="boot-icon" src="icon.png" alt="RemoteShowPro" draggable="false" />
            <div class="boot-title">RemoteShow<span class="boot-pro">Pro</span></div>
            <div class="boot-status">{translate("remote.loading", $dictionary)}</div>
            <div class="boot-footer">FreeShowPro · Vibe Dev Lab</div>
        </div>
    </Center>
{/if}

<svelte:head>
    <style>
        :root {
            --primary: #171d2b;
            --primary-lighter: #242d40;
            --primary-darker: #111621;
            --primary-darkest: #0b0e14;
            --text: #f1f5f9;
            --textInvert: #0b0e14;
            --secondary: #3b82f6;
            --secondary-opacity: rgba(59, 130, 246, 0.38);
            --secondary-text: #f8fafc;
            --transparent: #111621;

            --accent: #38bdf8;

            --connected: #22c55e;
            --disconnected: #ef4444;

            --red: rgb(239 68 68 / 0.25);

            --hover: rgb(148 163 184 / 0.08);
            --focus: rgb(59 130 246 / 0.16);
            /* --active: rgb(59 130 246 / 0.8); */

            /* --navigation-width: 18vw; */
            --navigation-width: 300px;

            --font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen-Sans, Ubuntu, Cantarell, "Helvetica Neue", sans-serif;
            --font-size: 1em;
        }

        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
            user-select: none;

            outline-offset: -4px;
            outline-color: var(--secondary);
        }

        html {
            height: 100%;
            font-family: var(--font-family);
            font-size: var(--font-size);
        }

        body {
            background-color: var(--primary);
            color: var(--text);
            transition: background-color 0.5s;

            font-family: inherit;
            font-size: inherit;

            height: 100%;
            display: flex;
            flex-direction: column;
            touch-action: manipulation;
        }

        /* Match FreeShow main app scrollbar */
        ::-webkit-scrollbar {
            width: 8px;
            height: 8px;
        }
        ::-webkit-scrollbar-track,
        ::-webkit-scrollbar-corner {
            background: rgb(255 255 255 / 0.05);
        }
        ::-webkit-scrollbar-thumb {
            background: rgb(255 255 255 / 0.3);
            border-radius: 8px;
        }
        ::-webkit-scrollbar-thumb:hover {
            background: rgb(255 255 255 / 0.5);
        }

        /* Firefox scrollbar */
        * {
            scrollbar-width: thin;
            scrollbar-color: rgb(255 255 255 / 0.3) rgb(255 255 255 / 0.05);
        }

        h1 {
            color: var(--secondary);
            text-align: center;
            padding-bottom: 20px;
        }

        h2 {
            color: var(--secondary);
            text-align: center;
            font-size: 1.3em;
            padding: 0;
            width: 100%;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            margin: 0;
        }

        .header {
            display: flex;
            justify-content: center;
            align-items: center;

            background-color: var(--primary-darker);
            color: var(--text);
            width: 100%;

            height: 56px; /* Match show item height */
            font-weight: 600;
            font-size: 1.05em;
        }

        /* CHECKERED */

        .checkered {
            /* background-color: var(--transparent); */
            background: repeating-conic-gradient(rgba(70, 70, 80, 0.1) 0% 25%, transparent 0% 50%) 50% / 26px 26px;
        }

        .boot-brand {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 10px;
            padding: 24px;
        }
        .boot-icon {
            width: 64px;
            height: 64px;
            border-radius: 16px;
            box-shadow: 0 8px 28px rgba(59, 130, 246, 0.28);
        }
        .boot-title {
            font-size: 1.4em;
            font-weight: 700;
            letter-spacing: 0.2px;
            color: var(--text);
        }
        .boot-pro {
            color: #38bdf8;
            margin-left: 2px;
        }
        .boot-status {
            font-size: 0.9em;
            opacity: 0.72;
        }
        .boot-footer {
            margin-top: 6px;
            font-size: 0.75em;
            letter-spacing: 0.5px;
            text-transform: uppercase;
            color: #94a3b8;
        }
    </style>
</svelte:head>
