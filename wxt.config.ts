import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  outDir: ".output",
  modules: ["@wxt-dev/module-react"],
  hooks: {
    "config:resolved": (wxt) => {
      if (wxt.config.browser !== "chrome" || wxt.config.manifestVersion !== 3)
        throw new Error("Only Chrome MV3 builds and packages are supported.");
    },
  },
  manifest: {
    name: "AVIS/KARG Attachment Assistant",
    version: "2.2.19",
    description:
      "AVIS/KARG tapşırıqlarında qoşmaları yoxlamaq və oxunma statusunu təsdiqlənən qaydada idarə etmək üçün panel.",
    permissions: ["activeTab", "scripting", "storage", "downloads"],
    action: {
      default_title: "AVIS/KARG Assistant",
      default_popup: "popup.html",
    },
  },
});
