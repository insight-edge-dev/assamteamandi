/**
 * S75 general guidance shown beside supplier records. Every line describes a
 * kind of business or a processing method in general and is labelled as such
 * on the page; nothing here is a claim about a particular supplier. Process
 * statements are limited to those checked against public references
 * (docs/84_S75_STAGE_1_2_BRAND_EXPERIENCE.md, "Content provenance").
 */
export const roleGuides: Record<
  string,
  { title: string; text: string; ask: string }
> = {
  factory: {
    title: 'Tea factories',
    text: 'A factory turns fresh leaf into made tea: withering, rolling or CTC, oxidation, drying and sorting into grades.',
    ask: 'Ask which grades are made, how they are packed and how samples are sent.',
  },
  manufacturer: {
    title: 'Manufacturers',
    text: 'A manufacturer processes leaf into finished grades, from its own gardens or from leaf it buys in.',
    ask: 'Ask where the leaf comes from and which grades are made regularly.',
  },
  estate: {
    title: 'Estates',
    text: 'An estate grows tea. Some also process their own leaf; others sell leaf or made tea through partners.',
    ask: 'Ask whether the tea is made on the estate and which harvest it comes from.',
  },
  wholesaler: {
    title: 'Wholesalers',
    text: 'A wholesaler buys made tea in bulk and resells it in trade quantities, often across several grades and sources.',
    ask: 'Ask about minimum quantities, the source of each grade and how quotes are confirmed.',
  },
  distributor: {
    title: 'Distributors',
    text: 'A distributor moves tea to shops, packers and resellers within a region.',
    ask: 'Ask which areas are served and how dispatch is arranged.',
  },
  'bulk-supplier': {
    title: 'Bulk suppliers',
    text: 'A bulk supplier sells tea in large trade quantities, usually in sacks or chests rather than retail packs.',
    ask: 'Ask about pack sizes, minimum order and how consistency between lots is handled.',
  },
  exporter: {
    title: 'Exporters',
    text: 'An exporter sells tea to buyers outside India. Export documentation depends on the destination.',
    ask: 'Ask which markets are served and which documents can be provided. Assam Tea Mandi does not check export credentials.',
  },
  brand: {
    title: 'Tea brands',
    text: 'A brand sells tea under its own name and may also supply retailers and cafés wholesale.',
    ask: 'Ask about wholesale terms, packaging and whether private-label packing is offered.',
  },
};

export const processGuides: Record<
  string,
  { title: string; points: string[] }
> = {
  ctc: {
    title: 'CTC in general',
    points: [
      'CTC stands for crush, tear, curl. Withered leaf passes through rollers set with sharp teeth that turn it into small, hard pellets.',
      'The even pellets give a quick, dark brew, which is why CTC suits tea bags.',
      'Finished CTC tea is sorted by particle size into broken grades, fannings and dust.',
    ],
  },
  orthodox: {
    title: 'Orthodox in general',
    points: [
      'Orthodox leaf is rolled, by hand or by machine, into wrinkled strips rather than cut into pellets.',
      'It is sorted into whole-leaf, broken, fannings and dust grades, which look distinct from one another.',
      'Leaf buds, called tips, show in some orthodox grades; tippy tea has an abundance of them.',
    ],
  },
  green: {
    title: 'Green tea in general',
    points: [
      'Green tea is heated soon after plucking, by steaming or pan-firing, to stop oxidation.',
      'Orthodox green tea is then rolled and dried.',
    ],
  },
};
