import { get } from "svelte/store"
import { alertUpdates, isDev } from "./../stores"

interface UpdateData {
    latestVersion: string
    changelog: string
    hasUpdate: boolean
}

export async function getUpdateData(currentVersion: string, _includeBeta: boolean): Promise<UpdateData> {
    // FreeShowPro uses its own release line (v1.0.0-beta+) and must not auto-prompt upstream ChurchApps/FreeShow builds
    return {
        latestVersion: currentVersion,
        changelog: "",
        hasUpdate: false
    }
}

export function checkForUpdates(_currentVersion: string) {
    if (get(isDev) || get(alertUpdates) === false) return
    return
}
