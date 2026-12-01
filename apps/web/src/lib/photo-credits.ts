/**
 * Photography used on public Marketplace surfaces. Every file is from
 * Wikimedia Commons, cropped, resized and re-encoded to WebP for the web
 * (adaptations of CC BY-SA works remain under the same licence).
 */
export const photoCredits = {
  pluckers: {
    src: '/images/marketplace/pluckers-wide.webp',
    srcTall: '/images/marketplace/pluckers-tall.webp',
    alt: 'Tea pluckers with baskets working between rows of tea bushes in an Assam garden',
    title: 'Tea workers',
    author: 'Nayan j Nath',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Tea_workers.jpg',
  },
  estate: {
    src: '/images/marketplace/estate-dibrugarh.webp',
    alt: 'Rows of tea bushes under shade trees on an estate in Dibrugarh district',
    title: 'A tea estate in Dibrugarh district, Assam',
    author: 'Joli',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source:
      'https://commons.wikimedia.org/wiki/File:A_tea_estate_in_Dibrugarh_district,_Assam.jpg',
  },
  river: {
    src: '/images/marketplace/estate-river.webp',
    alt: 'A tea estate on a riverbank, with shade trees above the bushes',
    title: 'Tea estate on the river',
    author: 'TR3268',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    source:
      'https://commons.wikimedia.org/wiki/File:Tea_estate_on_the_river.jpg',
  },
  ctc: {
    src: '/images/marketplace/ctc-drum.webp',
    alt: 'Granular CTC tea inside a drying drum',
    title: 'A closer view of CTC tea inside the drying roller',
    author: 'shankar s.',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    source:
      'https://commons.wikimedia.org/wiki/File:A_closer_view_of_CTC_tea_inside_the_drying_roller_(28729476766).jpg',
  },
  black: {
    src: '/images/marketplace/black-leaf.webp',
    alt: 'Loose, twisted Assam black tea leaves',
    title: 'Assam-hajua',
    author: 'Oraola',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Assam-hajua.jpg',
  },
  green: {
    src: '/images/marketplace/green-leaf.webp',
    alt: 'Flat, dried green tea leaves',
    title: 'Dried tea leaves, Longjin',
    author: 'Romain Guy',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
    source:
      'https://commons.wikimedia.org/wiki/File:Dried_tea_leaves,_Longjin.jpg',
  },
  orthodox: {
    src: '/images/marketplace/orthodox-leaf.webp',
    alt: 'Twisted orthodox Assam tea leaves with golden tips',
    title: 'Assam-Tee SFTGFOP1',
    author: 'soultea.de / André Helbig',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    source: 'https://commons.wikimedia.org/wiki/File:Assam-Tee_SFTGFOP1.jpg',
  },
  white: {
    src: '/images/marketplace/white-tea.webp',
    alt: 'A cup of pale silver needle white tea',
    title: 'Bai Hao Yinzhen or Silver needle White Tea',
    author: 'LDFrancis',
    license: 'Public domain',
    licenseUrl:
      'https://commons.wikimedia.org/wiki/File:Bai_Hao_Yinzhen_or_Silver_needle_White_Tea.JPG',
    source:
      'https://commons.wikimedia.org/wiki/File:Bai_Hao_Yinzhen_or_Silver_needle_White_Tea.JPG',
  },
} as const;

export type PhotoKey = keyof typeof photoCredits;
