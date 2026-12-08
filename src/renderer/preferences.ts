import type { AppSettings } from "../shared/types";

export function initPreferences(onSaved: (settings: AppSettings) => Promise<void>): void {
  const dialog = document.getElementById("prefs-dialog") as HTMLDialogElement;
  const form = document.getElementById("prefs-form") as HTMLFormElement;
  const profileSelect = document.getElementById("profile-select") as HTMLSelectElement;
  const statusEl = document.getElementById("prefs-status") as HTMLParagraphElement;
  const testBtn = document.getElementById("prefs-test") as HTMLButtonElement;
  const cancelBtn = document.getElementById("prefs-cancel") as HTMLButtonElement;

  async function fillForm(settings: AppSettings): Promise<void> {
    (form.elements.namedItem("baseUrl") as HTMLInputElement).value = settings.baseUrl;
    (form.elements.namedItem("basicAuthUser") as HTMLInputElement).value =
      settings.basicAuthUser;
    (form.elements.namedItem("basicAuthPassword") as HTMLInputElement).value =
      settings.basicAuthPassword;
    (form.elements.namedItem("skipDisliked") as HTMLInputElement).checked =
      settings.skipDisliked;

    try {
      const profiles = await window.codamp.coda.getProfiles();
      profileSelect.replaceChildren();
      for (const p of profiles) {
        const opt = document.createElement("option");
        opt.value = p.id;
        opt.textContent = p.label ?? p.name ?? p.id;
        profileSelect.appendChild(opt);
      }
      if (profiles.some((p) => p.id === settings.profile)) {
        profileSelect.value = settings.profile;
      } else if (profiles.length) {
        profileSelect.value = profiles[0].id;
      }
    } catch {
      profileSelect.replaceChildren();
      const opt = document.createElement("option");
      opt.value = settings.profile;
      opt.textContent = settings.profile;
      profileSelect.appendChild(opt);
    }
  }

  async function open(): Promise<void> {
    statusEl.textContent = "";
    const settings = await window.codamp.settings.get();
    await fillForm(settings);
    dialog.showModal();
  }

  cancelBtn.addEventListener("click", () => dialog.close());
  window.codamp.onOpenPreferences(() => void open());

  testBtn.addEventListener("click", async () => {
    statusEl.textContent = "Testing…";
    const partial = readFormPartial();
    await window.codamp.settings.set(partial);
    const res = await window.codamp.coda.testConnection();
    statusEl.textContent = res.ok ? "Connected." : `Failed: ${res.error}`;
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const partial = readFormPartial();
    const next = await window.codamp.settings.set(partial);
    await onSaved(next);
    dialog.close();
  });

  function readFormPartial(): Partial<AppSettings> {
    return {
      baseUrl: (form.elements.namedItem("baseUrl") as HTMLInputElement).value.trim(),
      profile: profileSelect.value,
      basicAuthUser: (form.elements.namedItem("basicAuthUser") as HTMLInputElement).value,
      basicAuthPassword: (form.elements.namedItem("basicAuthPassword") as HTMLInputElement)
        .value,
      skipDisliked: (form.elements.namedItem("skipDisliked") as HTMLInputElement).checked,
    };
  }
}