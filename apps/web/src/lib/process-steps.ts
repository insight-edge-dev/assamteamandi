/**
 * S78 M2: six steps of black tea manufacture, each paired with an S78
 * editorial illustration (public/images/s78/ill/). Shared by the homepage
 * process story and the Knowledge Hub field guide. Text is general and
 * simplified, and matches the reviewed "From garden to finished tea" diagram
 * in design/assets/s78/illustrations/. The CTC roller illustration
 * (process-04) was rejected in the S78 M2 audit because it draws the rollers
 * as meshing gears, so the shaping step uses the orthodox rolling table.
 */
/** Six steps of black tea manufacture, with the S78 editorial illustrations. */
export const PROCESS = [
  {
    file: 'process-01-plucking',
    name: 'Pluck',
    text: 'Tender shoots, usually two leaves and a bud, are picked by hand.',
    alt: 'Illustration: a hand plucking two young tea leaves and a bud',
  },
  {
    file: 'process-02-withering',
    name: 'Wither',
    text: 'Air moves through leaf spread in troughs, reducing its moisture.',
    alt: 'Illustration: a withering trough with a fan blowing air up through green leaf',
  },
  {
    file: 'process-03-orthodox-rolling',
    name: 'Shape',
    text: 'Orthodox rollers twist the leaf; CTC machines crush, tear and curl it into granules.',
    alt: 'Illustration: an orthodox rolling table twisting withered leaf',
  },
  {
    file: 'process-05-oxidation',
    name: 'Oxidise',
    text: 'Bruised leaf turns from green to coppery brown as it meets air.',
    alt: 'Illustration: a tray of leaf shading from green to coppery brown',
  },
  {
    file: 'process-06-drying',
    name: 'Dry',
    text: 'Hot air stops oxidation and dries the tea for storage.',
    alt: 'Illustration: a cutaway dryer with leaf moving on heated belts',
  },
  {
    file: 'process-07-grading',
    name: 'Sort',
    text: 'Vibrating screens separate the made tea into grades by particle size.',
    alt: 'Illustration: vibrating sorting screens dropping tea into three trays',
  },
] as const;
