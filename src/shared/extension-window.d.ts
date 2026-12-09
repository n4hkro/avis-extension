import type {
  EngineLaunchOptions,
  EngineLaunchResult,
  EngineRun,
  ExtensionState,
  PreflightReport,
  TaskResult,
  UnknownTaskGroup,
} from "@/features/task-processing/engine-types";

declare global {
  interface Window {
    __AVIS_EXTENSION_CONFIG__?: EngineLaunchOptions;
    __AVIS_EXTENSION_DOCUMENT__?: string;
    __AVIS_EXTENSION_RUN__?: string;
    __AVIS_EXTENSION_LAUNCH__?: (
      options?: EngineLaunchOptions,
    ) => Promise<EngineLaunchResult>;
    __AVIS_EXTENSION_RUNNING__?: boolean;
    __AVIS_EXTENSION_STOP__?: boolean;
    __AVIS_EXTENSION_STATE__?: ExtensionState | null;
    __AVIS_EXTENSION_COMPLETION__?: Promise<void>;
    __AVIS_DOWNLOAD_BRIDGE_INSTALLED__?: boolean;
    __AVIS_TASKTYPE_BADGES_V1__?: {
      scan: () => void;
      disconnect: () => void;
    };
    __AVIS_V4_PREFLIGHT__?: PreflightReport;
    __AVIS_V6_RUN__?: EngineRun;
    __AVIS_V7_RUN__?: EngineRun;
    __AVIS_V8_RUN__?: EngineRun;
    __AVIS_V8_UNKNOWN_TYPES__?: UnknownTaskGroup[];
    __AVIS_V9_RUN__?: EngineRun;
    __AVIS_V10_RUN__?: EngineRun;
    __AVIS_V11_RUN__?: EngineRun;
    __KARG_V3_RUN__?: EngineRun;
    documentDownloadResults?: TaskResult[];
  }
}
