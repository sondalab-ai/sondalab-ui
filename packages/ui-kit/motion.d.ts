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
