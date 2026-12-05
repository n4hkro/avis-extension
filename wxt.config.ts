import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  outDir: ".output",
  modules: ["@wxt-dev/module-react"],
  manifest: ({ browser }) => ({
    name: "AVIS/KARG Attachment Assistant",
    version: "2.2.12",
    description:
      "AVIS/KARG tapşırıqlarında qoşmaları yoxlamaq və oxunma statusunu təsdiqlənən qaydada idarə etmək üçün panel.",
    permissions: ["activeTab", "scripting", "storage", "downloads"],
    action: {
      default_title: "AVIS/KARG Assistant",
      default_popup: "popup.html",
    },
    ...(browser === "firefox"
      ? {
          browser_specific_settings: {
            gecko: {
              id: "avis-assistant@avis.local",
              data_collection_permissions: { required: ["none" as const] },
            },
          },
        }
      : {}),
  }),
});
