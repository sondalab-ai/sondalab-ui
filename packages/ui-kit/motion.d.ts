/* @sondalab/ui-kit — motion.d.ts */

/** The six kit motions. */
export type MotionRecipe = 'dialog' | 'toast' | 'tooltip' | 'segmented' | 'disclosure' | 'skeleton';

export interface MotionOptions {
  /** segmented: the side the new item lies on, 1 (after) or -1 (before). Both items slide that way. */
  direction?: 1 | -1;
  /** skeleton: the row's index; the row starts index x --sl-motion-stagger late. */
  index?: number;
}

export interface MotionRecipeSpec {
  /** [duration token, curve token] for the way in. */
  readonly in: readonly [string, string];
  /** [duration token, curve token] for the way out. */
  readonly out: readonly [string, string];
  /** The distance token. */
  readonly shift: string;
  readonly axis: 'x' | 'y';
  /** +1: the hidden end lies below (or after); -1: above (or before). */
  readonly sign: 1 | -1;
  readonly follow?: boolean;
  readonly stagger?: string;
}

/** Cells per tile side (8). */
export declare const TILE_CELLS: number;
/** Mask levels above 0 (64). */
export declare const LEVELS: number;
/** The 65 precomputed mask tiles, level 0 (no cell) to 64 (every cell), as CSS url() values. */
export declare const MASKS: readonly string[];
export declare const RECIPES: Readonly<Record<MotionRecipe, MotionRecipeSpec>>;
/**
 * The in-place content swap: fast both ways and no move, so a counter or an
 * icon changes where it stands. It is not one of RECIPES: swapContent drives it.
 */
export declare const SWAP: {
  /** [duration token, curve token] for the way in. */
  readonly in: readonly [string, string];
  /** [duration token, curve token] for the way out. */
  readonly out: readonly [string, string];
};

/** The [column, row] cells level k shows on one 8x8 tile: those where bayerAt(i, j) < k / 64. */
export declare function levelCells(k: number): Array<[number, number]>;

/**
 * Dissolve an element in. Resolves true when it has landed, false when a later
 * call on the same element cancelled it. No mask or move is left behind.
 */
export declare function dissolveIn(el: HTMLElement, recipe: MotionRecipe, opts?: MotionOptions): Promise<boolean>;

/**
 * Dissolve an element out. Resolves true at the end, false when cancelled. The
 * mask is removed on resolution: hide or remove the element straight after the await.
 */
export declare function dissolveOut(el: HTMLElement, recipe: MotionRecipe, opts?: MotionOptions): Promise<boolean>;

/**
 * Show a <dialog> with showModal() in the same task, then dissolve it in on the
 * dialog recipe. Resolves true when landed, false when a later call cancelled it.
 */
export declare function openDialog(el: HTMLDialogElement): Promise<boolean>;
/**
 * Dissolve a <dialog> out on the dialog recipe, then close() it in the same task.
 * Resolves true when closed, false when a later call cancelled it (it stays open).
 */
export declare function closeDialog(el: HTMLDialogElement): Promise<boolean>;
/** Unhide a toast in the same task, then dissolve it in. Resolves true when landed, false when cancelled. */
export declare function openToast(el: HTMLElement): Promise<boolean>;
/** Dissolve a toast out, then set hidden in the same task. Resolves true when hidden, false when cancelled. */
export declare function closeToast(el: HTMLElement): Promise<boolean>;
/** Unhide a tooltip in the same task, then dissolve it in. Resolves true when landed, false when cancelled. */
export declare function openTooltip(el: HTMLElement): Promise<boolean>;
/** Dissolve a tooltip out, then set hidden in the same task. Resolves true when hidden, false when cancelled. */
export declare function closeTooltip(el: HTMLElement): Promise<boolean>;

/**
 * Select `item` in its segmented control. The item is selected at once and
 * dissolves in while the old selected item dissolves out, both on the
 * 'segmented' recipe, moving toward the new item (direction +1 when it follows
 * the old one in document order, -1 when it precedes it); the old item is
 * unselected when its out phase ends. The state attribute is aria-pressed when
 * the item carries it, aria-selected otherwise. Resolves true when both phases
 * land (or when the item was already the only selected one), false when
 * either is cancelled.
 */
export declare function selectSegment(item: HTMLElement): Promise<boolean>;

/**
 * Open a disclosure: set aria-expanded="true" on `button`, unhide its
 * aria-controls panel, then dissolve the panel in on the 'disclosure' recipe.
 * Resolves true when it lands, false when cancelled.
 */
export declare function openDisclosure(button: HTMLElement): Promise<boolean>;

/**
 * Close a disclosure: set aria-expanded="false" on `button`, dissolve its
 * aria-controls panel out on the 'disclosure' recipe, then hide the panel in
 * the same task as the resolution. Resolves true when hidden, false when
 * cancelled (the panel stays shown).
 */
export declare function closeDisclosure(button: HTMLElement): Promise<boolean>;

/** Close the disclosure when aria-expanded is "true", open it otherwise. */
export declare function toggleDisclosure(button: HTMLElement): Promise<boolean>;

/** The callback swapContent runs between its out and in phases; it receives the element being swapped. */
export type SwapUpdate = (el: HTMLElement) => void;

/**
 * Dissolve `el` out, call update(el), then dissolve it in. Resolves true when
 * the in phase has landed, false when a later dissolve or swap on the same
 * element cancelled it (a later swap carries on from the mask level on
 * screen). Under reduced motion or a zero --sl-motion-fast, update runs at
 * once. If update throws, `el` dissolves back in and the promise rejects
 * with that error.
 */
export declare function swapContent(el: HTMLElement, update: SwapUpdate): Promise<boolean>;

/**
 * Draw the 8x3 thinking matrix (2px cells, 1px gap) in `el` while `el`, or its
 * closest ancestor with aria-busy, has aria-busy="true"; one step per
 * --sl-motion-mid, one still frame under reduced motion or a zero step. When
 * busy ends the cells are removed and `el` is hidden. Returns a function that
 * stops watching and removes the cells.
 */
export declare function mountThinking(el: HTMLElement): () => void;

/**
 * Build the level meter's cells in `el` (an .sl-level) once and return
 * { set(level), destroy() }. set clamps the level to 0..1 and treats a
 * non-number as 0; at 0 no cell is lit. Under reduced motion set() changes
 * nothing and the meter shows one still frame, the dither ramp. destroy()
 * removes the cells.
 */
export declare function mountLevel(el: HTMLElement): {
  set(level: number): void;
  destroy(): void;
};

/**
 * Hide every .sl-skeleton in `container`, then unhide and dissolve in each
 * block on the skeleton recipe, ordered by --sl-motion-stagger. Resolves when
 * every block has landed: true, or false when one was cancelled.
 */
export declare function revealBlocks(
  container: ParentNode,
  blocks: Iterable<HTMLElement> | ArrayLike<HTMLElement>,
): Promise<boolean>;

/**
 * Load an image into a canvas in two dithered passes on 2px cells at the
 * device pixel ratio: an 8px mosaic, then the image, each over
 * --sl-motion-slow on --sl-motion-ease. aria-busy is "true" on the canvas while
 * it runs and "false" once landed; under reduced motion the image is drawn at
 * once. Resolves true when it has landed, false when a later call replaced it.
 */
export declare function loadMosaic(canvas: HTMLCanvasElement, src: string): Promise<boolean>;
