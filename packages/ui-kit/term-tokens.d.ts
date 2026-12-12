// GENERATED from sondalab.tokens.json by scripts/gen-term-js.mjs — do not edit.

/** A terminal colour role. */
export type Role = "prompt" | "ok" | "warn" | "err" | "dim" | "accent";

/** A GLYPHS key. */
export type GlyphName = "done" | "fixed" | "failed" | "warn" | "active" | "pending" | "skipped" | "question" | "separator";

/** role -> SGR foreground parameters: ansi16 (the named-ANSI floor) and truecolor (the brand hue) */
export declare const ROLES: { readonly [R in Role]: { readonly ansi16: string; readonly truecolor: string } };

/** name -> unicode, ascii and role; ascii on a non-UTF-8 locale, TERM=dumb or SONDALAB_ASCII=1 */
export declare const GLYPHS: { readonly [G in GlyphName]: { readonly unicode: string; readonly ascii: string; readonly role: Role } };

/** layout integers: indent, labelWidth, blankBeforeSummary, maxWidth */
export declare const LAYOUT: {
  readonly indent: number;
  readonly labelWidth: number;
  readonly blankBeforeSummary: number;
  readonly maxWidth: number;
};

/** dither ramp, lightest to darkest; ascii[i] is the fallback for unicode[i] */
export declare const RAMP: {
  readonly unicode: readonly string[];
  readonly ascii: readonly string[];
};

/** burst spinner: frames (unicode) / ascii, one column wide, painted in role */
export declare const SPINNER: {
  readonly frames: readonly string[];
  readonly ascii: readonly string[];
  readonly intervalMs: number;
  readonly delayMs: number;
  readonly role: string;
};

/** decode effect: glyphs plus printable ASCII in randomAscii (inclusive code points) */
export declare const DECODE: {
  readonly glyphs: readonly string[];
  readonly randomAscii: readonly number[];
  readonly frames: number;
  readonly frameMs: number;
};

/** progress bar: cell count, role, percent column width */
export declare const PROGRESS: {
  readonly cells: number;
  readonly role: string;
  readonly percentWidth: number;
};

/** redraw cap, first-output budget and full-screen motion (clock, ambient rate, springs, gradient spinner, arming fill, toasts) */
export declare const MOTION: {
  readonly maxFps: number;
  readonly firstOutputMs: number;
  readonly fullScreenFps: number;
  readonly ambientFps: number;
  readonly restCells: number;
  readonly springs: {
    readonly rowMove: {
      readonly frequency: number;
      readonly damping: number;
    };
    readonly rowFade: {
      readonly frequency: number;
      readonly damping: number;
    };
    readonly rowLeave: {
      readonly frequency: number;
      readonly damping: number;
    };
    readonly scroll: {
      readonly frequency: number;
      readonly damping: number;
    };
    readonly overlay: {
      readonly frequency: number;
      readonly damping: number;
    };
    readonly toast: {
      readonly frequency: number;
      readonly damping: number;
    };
    readonly shake: {
      readonly frequency: number;
      readonly damping: number;
    };
  };
  readonly gradientSpinner: {
    readonly from: string;
    readonly to: string;
    readonly steps: number;
    readonly glyphHz: number;
    readonly flowCellsPerSecond: number;
  };
  readonly arming: {
    readonly from: string;
    readonly to: string;
    readonly ms: number;
  };
  readonly toast: {
    readonly ms: number;
    readonly max: number;
  };
};

/** name -> unicode, ascii: rounded light box drawing and the selection seam */
export declare const BOX: {
  readonly topLeft: {
    readonly unicode: string;
    readonly ascii: string;
  };
  readonly topRight: {
    readonly unicode: string;
    readonly ascii: string;
  };
  readonly bottomLeft: {
    readonly unicode: string;
    readonly ascii: string;
  };
  readonly bottomRight: {
    readonly unicode: string;
    readonly ascii: string;
  };
  readonly horizontal: {
    readonly unicode: string;
    readonly ascii: string;
  };
  readonly vertical: {
    readonly unicode: string;
    readonly ascii: string;
  };
  readonly seam: {
    readonly unicode: string;
    readonly ascii: string;
  };
};

/** name -> unicode, ascii: key names in hints */
export declare const KEYS: {
  readonly up: {
    readonly unicode: string;
    readonly ascii: string;
  };
  readonly down: {
    readonly unicode: string;
    readonly ascii: string;
  };
};

/** OSC 11 timeout and prompt retry cap */
export declare const ROBUSTNESS: {
  readonly osc11TimeoutMs: number;
  readonly promptRetries: number;
};

/** setting -> the environment variables that control it */
export declare const ENV: {
  readonly reducedMotion: readonly string[];
  readonly accessible: readonly string[];
  readonly noColor: readonly string[];
  readonly forceColor: readonly string[];
  readonly ci: readonly string[];
  readonly term: readonly string[];
  readonly colorTerm: readonly string[];
  readonly ascii: readonly string[];
};

/** TUI header: mark rows, accent mask ("a" paints accentRole), compact mark, columns between mark and text */
export declare const HEADER: {
  readonly mark: readonly string[];
  readonly markAccent: readonly string[];
  readonly compact: string;
  readonly compactAccent: string;
  readonly accentRole: string;
  readonly gap: number;
};

/** live work lanes: edge, track and back glyphs, stage glyphs with roles, comet and wave blends (from, to: a role, ground, ink or #rrggbb; mix: share of to) */
export declare const LANES: {
  readonly edge: {
    readonly unicode: string;
    readonly ascii: string;
  };
  readonly track: {
    readonly unicode: string;
    readonly ascii: string;
  };
  readonly back: {
    readonly unicode: string;
    readonly ascii: string;
    readonly role: string;
  };
  readonly stages: {
    readonly done: {
      readonly unicode: string;
      readonly ascii: string;
      readonly role: string;
    };
    readonly active: {
      readonly unicode: string;
      readonly ascii: string;
      readonly role: string;
    };
    readonly todo: {
      readonly unicode: string;
      readonly ascii: string;
      readonly role: string;
    };
    readonly skipped: {
      readonly unicode: string;
      readonly ascii: string;
      readonly role: string;
    };
  };
  readonly comet: {
    readonly head: {
      readonly from: string;
      readonly to: string;
      readonly mix: number;
    };
    readonly body: {
      readonly from: string;
      readonly to: string;
      readonly mix: number;
    };
    readonly tail: {
      readonly from: string;
      readonly to: string;
      readonly mix: number;
    };
  };
  readonly wave: {
    readonly passed: string;
    readonly crest: {
      readonly from: string;
      readonly to: string;
      readonly mix: number;
    };
    readonly label: {
      readonly from: string;
      readonly to: string;
      readonly mix: number;
    };
    readonly labelGround: {
      readonly from: string;
      readonly to: string;
      readonly mix: number;
    };
  };
};
