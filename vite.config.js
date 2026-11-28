import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Base relatif ('./') supaya hasil build bisa disajikan dari folder mana
// pun (GitHub Pages, Netlify, file statis) tanpa konfigurasi path.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
