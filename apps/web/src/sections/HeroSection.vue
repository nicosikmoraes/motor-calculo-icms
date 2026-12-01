<script setup lang="ts">
import AppIcon from '../components/AppIcon.vue'
import { DOWNLOAD_URL } from '../config'
</script>

<template>
  <section id="inicio" class="hero">
    <div class="container hero-grid">
      <div class="hero-copy">
        <p class="hero-eyebrow">Auditoria de ICMS para escritórios contábeis</p>
        <h1>Recalcule o ICMS das notas, item por item, e saiba onde está a diferença.</h1>
        <p class="hero-lead">
          O ContabiliNico lê os XMLs de NF-e e NFC-e, aplica as regras fiscais vigentes, compara o calculado
          com o declarado e guarda a memória de cada conta. Tudo no seu computador.
        </p>
        <div class="hero-actions">
          <a class="btn btn-primary" :href="DOWNLOAD_URL" rel="noopener"><AppIcon name="download" /> Baixar para Windows</a>
          <a class="btn btn-ghost" href="#como-funciona">Ver como funciona</a>
        </div>
        <ul class="hero-facts">
          <li><AppIcon name="offline" /> Funciona sem internet</li>
          <li><AppIcon name="shield" /> Notas ficam no seu computador</li>
          <li><AppIcon name="table" /> Exporta para Excel</li>
        </ul>
      </div>

      <figure class="hero-shot">
        <img src="/app-visao-geral.png" width="1280" height="774"
          alt="Tela de visão geral do ContabiliNico, com o menu lateral e os indicadores de notas recebidas, calculadas e a conferir." />
      </figure>
    </div>
  </section>
</template>

<style scoped>
.hero { position: relative; overflow: hidden; padding: clamp(56px, 8vw, 96px) 0 clamp(64px, 9vw, 110px); color: #e9eef7;
  background: radial-gradient(70% 70% at 85% 10%, #455fdb4d 0%, transparent 60%), radial-gradient(50% 60% at 0% 100%, #5675f026 0%, transparent 70%), var(--navy); }
.hero-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); align-items: center; gap: clamp(32px, 5vw, 64px); }
.hero-eyebrow { margin: 0; color: #9db0ff; font-size: 12px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
h1 { margin: 14px 0 18px; color: #fff; font-size: clamp(34px, 5vw, 54px); font-weight: 800; line-height: 1.05; letter-spacing: -.04em; }
.hero-lead { max-width: 560px; margin: 0; color: #b7c3d8; font-size: 18px; line-height: 1.65; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 30px; }
.hero-facts { display: flex; flex-wrap: wrap; gap: 10px 22px; margin: 28px 0 0; padding: 0; list-style: none; color: #c5cfe0; font-size: 14px; }
.hero-facts li { display: inline-flex; align-items: center; gap: 7px; }
.hero-facts .app-icon { color: #9db0ff; }
.hero-shot { margin: 0; overflow: hidden; border: 1px solid #ffffff1f; border-radius: 16px; background: #0b1322; box-shadow: 0 30px 80px #0007; transform: perspective(1400px) rotateY(-6deg); }
.hero-shot img { width: 100%; height: auto; }

@media (max-width: 900px) {
  .hero-grid { grid-template-columns: minmax(0, 1fr); }
  .hero-shot { transform: none; }
}
</style>
