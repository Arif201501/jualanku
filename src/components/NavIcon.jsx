// Ikon navigasi garis (stroke currentColor) dari desainer — diimpor mentah (?raw)
// supaya warnanya mengikuti warna teks tab (aktif = primary, non-aktif = ink-soft).
// nav-laba.svg dibuat integrator dengan gaya garis yang sama (desainer hanya
// menyediakan 5 ikon; Laba butuh ikon ke-6).
import homeSvg from '../assets/icons/nav-home.svg?raw'
import produksiSvg from '../assets/icons/nav-produksi.svg?raw'
import jualanSvg from '../assets/icons/nav-jualan.svg?raw'
import stokSvg from '../assets/icons/nav-stok.svg?raw'
import labaSvg from '../assets/icons/nav-laba.svg?raw'
import agenSvg from '../assets/icons/nav-agen.svg?raw'
import pengaturanSvg from '../assets/icons/nav-pengaturan.svg?raw'

export const NAV_ICONS = {
  beranda: homeSvg,
  produksi: produksiSvg,
  jualan: jualanSvg,
  stok: stokSvg,
  laba: labaSvg,
  agen: agenSvg,
  pengaturan: pengaturanSvg,
}

export default function NavIcon({ id }) {
  return (
    <span
      className="block h-5 w-5 [&_svg]:block [&_svg]:h-5 [&_svg]:w-5"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: NAV_ICONS[id] }}
    />
  )
}
