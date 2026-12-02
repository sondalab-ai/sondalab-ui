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
 * Draw the 8x3 thinking matrix (2px cells, 1px gap) in `el` while `el`, or its
 * closest ancestor with aria-busy, has aria-busy="true"; one step per
 * --sl-motion-mid, one still frame under reduced motion or a zero step. When
 * busy ends the cells are removed and `el` is hidden. Returns a function that
 * stops watching and removes the cells.
 */
export declare function mountThinking(el: HTMLElement): () => void;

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
