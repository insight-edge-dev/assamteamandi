// S78: pre-sized, compressed derivatives of licensed photos. Originals untouched.
const path=require('path');const fs=require('fs');
const sharp=require(require.resolve('sharp',{paths:[path.dirname(require.resolve('next/package.json',{paths:['apps/web']}))]}));
const src='apps/web/public/images/marketplace/';const out='apps/web/public/images/s78/';fs.mkdirSync(out,{recursive:true});
const jobs=[
 // hero
 ['pluckers-wide','hero-wide-1600',1600,1040,58,'centre'],['pluckers-wide','hero-wide-1100',1100,715,56,'centre'],
 ['pluckers-tall','hero-tall-780',780,900,40,'centre'],['pluckers-tall','hero-tall-520',520,600,50,'centre'],
 // tea class crops 4:3
 ['ctc-granules-macro','tea-ctc-bp-960',960,720,62,'centre'],['ctc-granules-macro','tea-ctc-bp-560',560,420,60,'centre'],
 ['ctc-sorting-sifter','tea-ctc-bop-960',960,720,62,'south'],['ctc-sorting-sifter','tea-ctc-bop-560',560,420,60,'south'],
 ['ctc-drum','tea-ctc-dust-960',960,720,62,'south'],['ctc-drum','tea-ctc-dust-560',560,420,60,'south'],
 ['orthodox-leaf','tea-orthodox-a-960',900,675,64,'centre'],['orthodox-leaf','tea-orthodox-a-560',560,420,62,'centre'],
 ['black-leaf','tea-orthodox-b-960',960,720,62,'centre'],['black-leaf','tea-orthodox-b-560',560,420,60,'centre'],
 // sections
 ['estate-river','estate-river-1200',1200,780,58,'centre'],['estate-river','estate-river-700',700,455,56,'centre'],
 ['estate-lakhimpur-shade','estate-lakhimpur-1440',1440,810,56,'centre'],['estate-lakhimpur-shade','estate-lakhimpur-800',800,450,54,'centre'],
 ['estate-dibrugarh','estate-dibrugarh-1200',1200,750,58,'centre'],['estate-dibrugarh','estate-dibrugarh-700',700,440,56,'centre'],
 ['plucker-nagaon','plucker-800',800,600,58,'north'],
];
(async()=>{for(const [s,o,w,h,q,pos] of jobs){const m=await sharp(src+s+'.webp').metadata();
 await sharp(src+s+'.webp').resize(Math.min(w,m.width),Math.round(Math.min(w,m.width)*h/w),{fit:'cover',position:pos}).webp({quality:q,effort:6}).toFile(out+o+'.webp');
 const st=fs.statSync(out+o+'.webp');const mm=await sharp(out+o+'.webp').metadata();console.log(o,mm.width+'x'+mm.height,Math.round(st.size/1024)+'KB');}})();

// BOP uses a close crop of the same granules photograph so it reads
// differently from BP (run after the jobs above have finished).
async function bopCrop() {
  const s = src + 'ctc-granules-macro.webp';
  const m = await sharp(s).metadata();
  const w = Math.round(m.width * 0.42), h = Math.round((w * 3) / 4);
  for (const [o, W, q] of [['tea-ctc-bop-960', 960, 62], ['tea-ctc-bop-560', 560, 60]])
    await sharp(s)
      .extract({ left: Math.round(m.width * 0.3), top: Math.round(m.height * 0.35), width: w, height: h })
      .resize(Math.min(W, w)).webp({ quality: q, effort: 6 }).toFile(out + o + '.webp');
}
setTimeout(() => bopCrop(), 15000);
