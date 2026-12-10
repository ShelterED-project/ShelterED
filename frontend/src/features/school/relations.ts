import type { ParentRelation } from './schoolApi'

/** Ким дорослий доводиться дитині: підписи для списку й форми привʼязки. */
export const relationLabels: Record<ParentRelation, string> = {
  mother: 'мама',
  father: 'тато',
  grandparent: 'бабуся або дідусь',
  sibling: 'брат або сестра',
  guardian: 'опікун',
  other: 'інший дорослий',
}
