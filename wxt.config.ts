import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  outDir: ".output",
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "AVIS/KARG Attachment Assistant",
    version: "1.2.0",
    description:
      "AVIS/KARG tapşırıqlarında qoşmaları yoxlamaq və oxunma statusunu təsdiqlənən qaydada idarə etmək üçün panel.",
    permissions: ["activeTab", "scripting", "storage"],
    action: {
      default_title: "AVIS/KARG Assistant",
      default_popup: "popup.html",
    },
  },
});
