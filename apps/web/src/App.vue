<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from './components/AppIcon.vue'
import HeroSection from './sections/HeroSection.vue'
import HowItWorks from './sections/HowItWorks.vue'
import FeaturesSection from './sections/FeaturesSection.vue'
import DownloadSection from './sections/DownloadSection.vue'
import SupportSection from './sections/SupportSection.vue'
import SiteFooter from './sections/SiteFooter.vue'
import { DOWNLOAD_URL } from './config'

const menuOpen = ref(false)
const links = [
  { href: '#como-funciona', label: 'Como funciona' },
  { href: '#recursos', label: 'Recursos' },
  { href: '#baixar', label: 'Baixar' },
  { href: '#apoiar', label: 'Apoiar' },
]
</script>

<template>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="#inicio" aria-label="ContabiliNico, início">
        <span class="brand-mark" aria-hidden="true"><AppIcon name="document-check" /></span>
        ContabiliNico
      </a>
      <button class="menu-toggle" type="button" :aria-expanded="menuOpen" aria-controls="site-nav" @click="menuOpen = !menuOpen">
        Menu
      </button>
      <nav id="site-nav" class="site-nav" :class="{ open: menuOpen }" aria-label="Seções">
        <a v-for="link in links" :key="link.href" :href="link.href" @click="menuOpen = false">{{ link.label }}</a>
        <a class="btn btn-primary nav-cta" :href="DOWNLOAD_URL" rel="noopener"><AppIcon name="download" /> Baixar</a>
      </nav>
    </div>
  </header>

  <main>
    <HeroSection />
    <HowItWorks />
    <FeaturesSection />
    <DownloadSection />
    <SupportSection />
  </main>
  <SiteFooter />
</template>

<style scoped>
.site-header { position: sticky; top: 0; z-index: 20; border-bottom: 1px solid #ffffff14; background: #111c2ef2; backdrop-filter: blur(10px); }
.header-inner { display: flex; align-items: center; justify-content: space-between; gap: 24px; min-height: 68px; }
.brand { display: inline-flex; align-items: center; gap: 10px; color: #fff; font-size: 18px; font-weight: 780; letter-spacing: -.03em; text-decoration: none; }
.brand-mark { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 9px; background: var(--brand); }
.brand-mark .app-icon { width: 21px; height: 21px; }
.site-nav { display: flex; align-items: center; gap: 26px; }
.site-nav a:not(.btn) { color: #c5cfe0; font-size: 15px; font-weight: 600; text-decoration: none; }
.site-nav a:not(.btn):hover { color: #fff; }
.nav-cta { min-height: 40px; padding: 0 16px; }
.menu-toggle { display: none; min-height: 40px; padding: 0 14px; border: 1px solid #ffffff3a; border-radius: 9px; background: transparent; color: #fff; font-weight: 700; cursor: pointer; }

@media (max-width: 760px) {
  .menu-toggle { display: inline-flex; align-items: center; }
  .site-nav { position: absolute; top: 68px; right: 0; left: 0; display: none; flex-direction: column; align-items: stretch; gap: 4px; padding: 12px 16px 18px; background: var(--navy); border-bottom: 1px solid #ffffff14; }
  .site-nav.open { display: flex; }
  .site-nav a:not(.btn) { padding: 12px 4px; }
  .nav-cta { margin-top: 6px; }
}
</style>
