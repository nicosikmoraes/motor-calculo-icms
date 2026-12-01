import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { Server } from 'node:http';
import { AppModule } from '../../src/app.module.js';
import { configureCors } from '../../src/http/cors.js';

/** A landing pública chama a API pelo navegador: só as origens listadas em CORS_ORIGINS podem. */
describe('CORS da landing pública', () => {
  let app: INestApplication<Server>;

  async function start(origins: string | undefined): Promise<void> {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    configureCors(app, origins);
    await app.init();
  }

  afterEach(async () => {
    await app?.close();
  });

  it('libera o preflight da origem cadastrada com os cabeçalhos do pagamento', async () => {
    await start('https://contabilinico.example, https://outra.example');
    const response = await request(app.getHttpServer())
      .options('/donation-orders/mercadopago')
      .set('Origin', 'https://contabilinico.example')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type,x-donation-intent,idempotency-key');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('https://contabilinico.example');
    const allowed = String(response.headers['access-control-allow-headers']).toLowerCase();
    for (const header of ['authorization', 'content-type', 'x-donation-intent', 'idempotency-key']) {
      expect(allowed).toContain(header);
    }
  });

  it('não libera uma origem fora da lista', async () => {
    await start('https://contabilinico.example');
    const response = await request(app.getHttpServer()).get('/').set('Origin', 'https://atacante.example');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('sem CORS_ORIGINS, nenhuma origem é liberada (o desktop não precisa de CORS)', async () => {
    await start(undefined);
    const response = await request(app.getHttpServer()).get('/').set('Origin', 'https://contabilinico.example');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});
