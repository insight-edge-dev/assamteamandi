import type { Prisma } from '../src/generated/prisma/client';

export const demoSuppliers = [
  {
    slug: 'borpathar-leaf-works',
    name: 'Borpathar Leaf Works',
    city: 'Dibrugarh',
    region: 'dibrugarh',
    roles: ['manufacturer', 'factory'],
    process: 'ctc',
    type: 'black',
    note: 'Explore a sample processing-company profile and its tea catalog.',
  },
  {
    slug: 'namrup-tea-collective',
    name: 'Namrup Tea Collective',
    city: 'Namrup',
    region: 'dibrugarh',
    roles: ['estate', 'bulk-supplier'],
    process: 'orthodox',
    type: 'black',
    note: 'A fictional estate profile illustrating garden-to-buyer discovery.',
  },
  {
    slug: 'jorhat-tea-traders',
    name: 'Jorhat Tea Traders',
    city: 'Jorhat',
    region: 'jorhat',
    roles: ['wholesaler', 'distributor'],
    process: 'ctc',
    type: 'black',
    note: 'An example wholesale catalog for testing supplier discovery.',
  },
  {
    slug: 'brahmaputra-tea-house',
    name: 'Brahmaputra Tea House',
    city: 'Guwahati',
    region: 'guwahati',
    roles: ['brand', 'wholesaler'],
    process: 'orthodox',
    type: 'green',
    note: 'A fictional tea-brand profile with a sample green-tea range.',
  },
  {
    slug: 'tinsukia-tea-exchange',
    name: 'Tinsukia Tea Exchange',
    city: 'Tinsukia',
    region: 'tinsukia',
    roles: ['exporter', 'bulk-supplier'],
    process: 'ctc',
    type: 'black',
    note: 'A demonstration exporter profile. No export credentials are claimed.',
  },
  {
    slug: 'sivasagar-leaf-company',
    name: 'Sivasagar Leaf Company',
    city: 'Sivasagar',
    region: 'sivasagar',
    roles: ['estate', 'manufacturer'],
    process: 'orthodox',
    type: 'green',
    note: 'An example of a garden and manufacturer sharing one company identity.',
  },
  {
    slug: 'tezpur-tea-supply',
    name: 'Tezpur Tea Supply',
    city: 'Tezpur',
    region: 'tezpur',
    roles: ['distributor', 'bulk-supplier'],
    process: 'ctc',
    type: 'black',
    note: 'A sample distribution-company profile for exploring business types.',
  },
  {
    slug: 'upper-assam-tea-studio',
    name: 'Upper Assam Tea Studio',
    city: 'Jorhat',
    region: 'jorhat',
    roles: ['brand', 'manufacturer'],
    process: 'orthodox',
    type: 'black',
    note: 'A fictional brand and manufacturer demonstrating a multi-role listing.',
  },
] as const;

export async function seedDemo(db: Prisma.TransactionClient): Promise<void> {
  const roles = [
    'manufacturer',
    'estate',
    'factory',
    'wholesaler',
    'exporter',
    'distributor',
    'brand',
    'bulk-supplier',
  ];
  for (const [sortOrder, slug] of roles.entries()) {
    const name =
      slug === 'bulk-supplier'
        ? 'Bulk supplier'
        : slug[0]!.toUpperCase() + slug.slice(1);
    await db.businessRole.upsert({
      where: { slug },
      update: {},
      create: { slug, name, sortOrder },
    });
  }
  for (const [slug, name, description] of [
    ['black', 'Black tea', 'Explore black tea products and suppliers.'],
    ['green', 'Green tea', 'Explore green tea products and suppliers.'],
    [
      'white',
      'White tea',
      'Browse the white tea category. Product availability depends on supplier listings.',
    ],
  ])
    await db.teaType.upsert({
      where: { slug: slug! },
      update: {},
      create: { slug: slug!, name: name!, description: description! },
    });
  for (const [slug, name] of [
    ['ctc', 'CTC'],
    ['orthodox', 'Orthodox'],
  ]) {
    await db.processingMethod.upsert({
      where: { slug: slug! },
      update: {},
      create: { slug: slug!, name: name! },
    });
  }
  for (const [slug, name] of [
    ['bop', 'BOP'],
    ['bp', 'BP'],
    ['dust', 'Dust'],
    ['whole-leaf', 'Whole leaf'],
  ]) {
    await db.grade.upsert({
      where: { slug: slug! },
      update: {},
      create: { slug: slug!, name: name! },
    });
  }
  const india = await db.region.upsert({
    where: { slug: 'india' },
    update: {},
    create: {
      slug: 'india',
      name: 'India',
      countryCode: 'IN',
      description: 'Discover tea businesses by region across India.',
    },
  });
  const assam = await db.region.upsert({
    where: { slug: 'assam' },
    update: {},
    create: {
      slug: 'assam',
      name: 'Assam',
      countryCode: 'IN',
      parentId: india.id,
      description:
        'Browse suppliers and sample tea catalogs from Assam. All current profiles are labelled demonstration data.',
    },
  });
  for (const [slug, name] of [
    ['dibrugarh', 'Dibrugarh'],
    ['jorhat', 'Jorhat'],
    ['guwahati', 'Guwahati'],
    ['tinsukia', 'Tinsukia'],
    ['sivasagar', 'Sivasagar'],
    ['tezpur', 'Tezpur'],
  ]) {
    await db.region.upsert({
      where: { slug: slug! },
      update: {},
      create: {
        slug: slug!,
        name: name!,
        parentId: assam.id,
        countryCode: 'IN',
        description: `Explore ${name} company profiles and their tea catalogs. Current listings are fictional demonstration data.`,
      },
    });
  }
  for (const supplier of demoSuppliers) {
    const existing = await db.organization.findUnique({
      where: { slug: supplier.slug },
    });
    // Never repurpose or overwrite an existing real company with a matching slug.
    if (existing) continue;
    const org = await db.organization.create({
      data: {
        slug: supplier.slug,
        publicName: supplier.name,
        description: `Fictional demonstration company. ${supplier.note} This is not a real supplier and cannot be contacted.`,
        city: supplier.city,
        region: { connect: { slug: supplier.region } },
        status: 'APPROVED',
        publishedAt: new Date('2026-11-01T00:00:00Z'),
        isDemo: true,
        capabilities: ['Sample company profile', 'Demonstration tea catalog'],
        roles: {
          create: supplier.roles.map((slug) => ({
            role: { connect: { slug } },
          })),
        },
        teaTypes: { create: { teaType: { connect: { slug: supplier.type } } } },
        processingMethods: {
          create: { processingMethod: { connect: { slug: supplier.process } } },
        },
      },
    });
    const logo = await db.mediaAsset.create({
      data: {
        organizationId: org.id,
        storageKey: `demo/${org.id}.svg`,
        mimeType: 'image/svg+xml',
        byteSize: 400,
        width: 240,
        height: 240,
        altText: `${supplier.name} fictional demo monogram`,
        license: 'CC0 - project-authored fictional demo artwork',
        visibility: 'PUBLIC',
        status: 'APPROVED',
      },
    });
    await db.organizationMedia.create({
      data: { organizationId: org.id, mediaAssetId: logo.id, purpose: 'LOGO' },
    });
    for (const [i, label] of ['Everyday', 'Breakfast', 'Select'].entries()) {
      const grade =
        supplier.process === 'ctc' ? ['bop', 'bp', 'dust'][i]! : 'whole-leaf';
      await db.teaProduct.create({
        data: {
          organization: { connect: { id: org.id } },
          slug: `${label.toLowerCase()}-${supplier.type}-tea`,
          title: `${label} ${supplier.type === 'green' ? 'Green' : 'Black'} Tea`,
          description: `Synthetic catalog example from ${supplier.name}. These specifications demonstrate the listing format and are not a live product offer.`,
          teaType: { connect: { slug: supplier.type } },
          processingMethod: { connect: { slug: supplier.process } },
          grade: { connect: { slug: grade } },
          origin: { connect: { slug: supplier.region } },
          specifications: {
            Format: 'Loose leaf (sample)',
            Packaging: 'Supplier information will appear here',
            Availability: 'Demonstration only',
          },
          status: 'APPROVED',
          publishedAt: new Date('2026-11-01T00:00:00Z'),
        },
      });
    }
  }
  // Demonstrate historical URLs without renaming or overwriting current data.
  for (const supplier of demoSuppliers) {
    const org = await db.organization.findUnique({
      where: { slug: supplier.slug },
      include: { products: true },
    });
    if (!org?.isDemo) continue;
    await db.organizationSlug.createMany({
      data: [{ slug: `${org.slug}-previous`, organizationId: org.id }],
      skipDuplicates: true,
    });
    await db.teaProductSlug.createMany({
      data: org.products.map((product) => ({
        organizationId: org.id,
        productId: product.id,
        slug: `${product.slug}-previous`,
      })),
      skipDuplicates: true,
    });
  }
}
