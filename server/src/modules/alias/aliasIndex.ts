/**
 * The alias dictionary - signal #1 of the hybrid scorer, and the strongest one.
 *
 * Built in-process from whatever the repository returns, so a product's aliases
 * are the single place you teach the system a new spelling. Four lookup tables
 * are maintained, from strictest to loosest:
 *
 *   exact         "शक्कर"        verbatim, original script  -> weight 1.00
 *   normalized    "suger"       case/punctuation-folded     -> weight 0.95
 *   transliterated"shakkar"     Indic romanised             -> weight 0.86
 *   token         "wheat"       single word inside an alias -> weight 0.55
 *
 * The weights are deliberately spread: an exact vernacular hit should beat a
 * token hit decisively, otherwise "Flour" would tie with "शक्कर".
 */
import type { AliasHit, NormalizedLine, Product } from '../../types/domain.js';
import { compactKey, normalizeKey, tokenize } from './normalizer.js';
import { transliterate } from './transliterate.js';
import { detectScript } from './transliterate.js';

type MatchType = AliasHit['matchType'];

const WEIGHTS: Record<MatchType, number> = {
  exact: 1,
  normalized: 0.95,
  transliterated: 0.86,
  token: 0.55,
};

interface IndexEntry {
  productId: string;
  canonicalName: string;
  alias: string;
  script: string;
}

export interface IAliasMatcher {
  /** Direct dictionary lookups for one normalized line. */
  match(line: Pick<NormalizedLine, 'original' | 'productText' | 'normalized' | 'transliterated' | 'tokens'>): AliasHit[];
  /** Best alias-based score for a specific product, used by the scorer. */
  scoreProduct(
    line: Pick<NormalizedLine, 'original' | 'productText' | 'normalized' | 'transliterated' | 'tokens'>,
    product: Product,
  ): { score: number; alias: string | null; matchType: MatchType | null };
  readonly size: number;
}

export class AliasIndex implements IAliasMatcher {
  private readonly exact = new Map<string, IndexEntry[]>();
  private readonly normalized = new Map<string, IndexEntry[]>();
  private readonly transliterated = new Map<string, IndexEntry[]>();
  private readonly tokens = new Map<string, IndexEntry[]>();
  private aliasCount = 0;

  private constructor() {}

  static build(products: readonly Product[]): AliasIndex {
    const index = new AliasIndex();

    for (const product of products) {
      // The canonical name is always an implicit alias of itself.
      const aliases = new Set<string>([product.canonicalName, ...product.aliases]);
      if (product.brand) aliases.add(`${product.brand} ${product.canonicalName}`);

      for (const alias of aliases) {
        const trimmed = alias.trim();
        if (!trimmed) continue;

        const entry: IndexEntry = {
          productId: product.id,
          canonicalName: product.canonicalName,
          alias: trimmed,
          script: detectScript(trimmed) ?? 'Latin',
        };
        index.aliasCount += 1;

        push(index.exact, trimmed, entry);
        push(index.normalized, normalizeKey(trimmed), entry);
        push(index.normalized, compactKey(trimmed), entry);
        push(index.transliterated, normalizeKey(transliterate(trimmed)), entry);

        // Only index tokens that are discriminative enough to be useful.
        for (const token of tokenize(trimmed)) {
          if (token.length >= 3) push(index.tokens, token, entry);
        }
      }
    }

    return index;
  }

  get size(): number {
    return this.aliasCount;
  }

  match(
    line: Pick<NormalizedLine, 'original' | 'productText' | 'normalized' | 'transliterated' | 'tokens'>,
  ): AliasHit[] {
    /** productId -> best hit so far (a product should appear at most once). */
    const best = new Map<string, AliasHit>();

    const consider = (entries: IndexEntry[] | undefined, matchType: MatchType) => {
      if (!entries) return;
      for (const entry of entries) {
        const weight = WEIGHTS[matchType];
        const existing = best.get(entry.productId);
        if (existing && existing.weight >= weight) continue;
        best.set(entry.productId, {
          alias: entry.alias,
          productId: entry.productId,
          canonicalName: entry.canonicalName,
          script: entry.script,
          matchType,
          weight,
        });
      }
    };

    // Strictest first; `consider` keeps the highest weight per product.
    consider(this.exact.get(line.productText.trim()), 'exact');
    consider(this.exact.get(line.original.trim()), 'exact');
    consider(this.normalized.get(line.normalized), 'normalized');
    consider(this.normalized.get(line.normalized.replace(/\s+/g, '')), 'normalized');
    consider(this.normalized.get(normalizeKey(line.productText)), 'normalized');
    consider(this.transliterated.get(normalizeKey(line.transliterated)), 'transliterated');

    for (const token of line.tokens) {
      consider(this.tokens.get(token), 'token');
    }

    return [...best.values()].sort((a, b) => b.weight - a.weight);
  }

  scoreProduct(
    line: Pick<NormalizedLine, 'original' | 'productText' | 'normalized' | 'transliterated' | 'tokens'>,
    product: Product,
  ): { score: number; alias: string | null; matchType: MatchType | null } {
    const hit = this.match(line).find((candidate) => candidate.productId === product.id);
    if (!hit) return { score: 0, alias: null, matchType: null };
    return { score: hit.weight, alias: hit.alias, matchType: hit.matchType };
  }

  /** Every product id reachable by any alias table for this line. */
  candidateIds(
    line: Pick<NormalizedLine, 'original' | 'productText' | 'normalized' | 'transliterated' | 'tokens'>,
  ): string[] {
    return this.match(line).map((hit) => hit.productId);
  }
}

function push(map: Map<string, IndexEntry[]>, key: string, entry: IndexEntry): void {
  if (!key) return;
  const existing = map.get(key);
  if (existing) {
    if (!existing.some((e) => e.productId === entry.productId && e.alias === entry.alias)) existing.push(entry);
  } else {
    map.set(key, [entry]);
  }
}
