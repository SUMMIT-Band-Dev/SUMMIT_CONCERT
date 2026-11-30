import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../app.module.js';
import { createSearchClient } from './youtube.module.js';
import { HttpYoutubeSearchClient } from './youtube-search.client.js';
import { configureHttp, createHttpAdapter } from '../app.setup.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { STORAGE_CLIENT } from '../storage/storage.client.js';

let app: NestExpressApplication | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
  vi.unstubAllGlobals();
});

describe('유튜브 개편 — 앱 기동과 인증', () => {
  it('배치 키 설정 없이 기동하고 PUT·DELETE 미인증 요청은 DB 접근 전에 거부한다', async () => {
    const fetchStub = vi.fn();
    vi.stubGlobal('fetch', fetchStub);
    const concertFind = vi.fn();
    const concertUpdate = vi.fn();
    const update = vi.fn();
    const ticketUpdate = vi.fn();
    // 외부 DB·Storage를 대체한다. 이 테스트는 실제 데이터에 접근하지 않는다.
    const config = {
      get: (name: string) => {
        if (
          name === 'NAVER_MAP_CLIENT_ID' ||
          name === 'NAVER_MAP_CLIENT_SECRET'
        )
          return 'test-only-map-key';
        if (name === 'PUBLIC_SITE_URL') return 'http://localhost:3000';
        if (name === 'REVALIDATE_SECRET')
          return 'test-only-revalidate-'.repeat(3);
        return undefined;
      },
      getOrThrow: (name: string) => {
        if (name === 'JWT_SECRET') return 'test-only-secret-'.repeat(3);
        if (
          name === 'NAVER_MAP_CLIENT_ID' ||
          name === 'NAVER_MAP_CLIENT_SECRET'
        )
          return 'test-only-map-key';
        if (name === 'PUBLIC_SITE_URL') return 'http://localhost:3000';
        if (name === 'REVALIDATE_SECRET')
          return 'test-only-revalidate-'.repeat(3);
        throw new Error(`예상하지 않은 필수 설정: ${name}`);
      },
    };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(config)
      .overrideProvider(PrismaService)
      .useValue({
        setlist: { update },
        ticket: { update: ticketUpdate },
        concert: { findUnique: concertFind, update: concertUpdate },
      })
      .overrideProvider(STORAGE_CLIENT)
      .useValue({})
      .compile();
    app =
      moduleRef.createNestApplication<NestExpressApplication>(
        createHttpAdapter(),
      );
    configureHttp(app, { trustProxyHops: 0, corsAllowedOrigins: [] });
    await app.init();

    await request(app.getHttpServer())
      .put('/songs/50/youtube-url')
      .send({ url: 'https://youtu.be/BTo-I-gCAxk' })
      .expect(401);
    await request(app.getHttpServer())
      .delete('/songs/50/youtube-url')
      .expect(401);
    // 외부 검색 쿼터를 쓰는 자동 연결도 로그인 없이는 DB·검색에 닿기 전에 거부한다
    await request(app.getHttpServer())
      .post('/youtube/auto-link')
      .send({ songIds: ['50'] })
      .expect(401);
    expect(update).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .put('/ticket')
      .send({ description: '테스트' })
      .expect(401);
    expect(ticketUpdate).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .put('/concert/images/poster')
      .attach(
        'file',
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        'poster.png',
      )
      .expect(401);
    await request(app.getHttpServer())
      .post('/venue/geocode')
      .send({ address: '서울특별시 마포구 양화로 100-10' })
      .expect(401);
    expect(concertFind).not.toHaveBeenCalled();
    expect(concertUpdate).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(ticketUpdate).not.toHaveBeenCalled();
    expect(fetchStub).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .get('/youtube/recommendations')
      .expect(404);
    await request(app.getHttpServer()).get('/youtube/quota').expect(404);
  });
});

describe('유튜브 검색 클라이언트 키 읽기', () => {
  const configOf = (value: unknown) => ({ get: () => value }) as unknown as ConfigService;

  it('키가 없거나 너무 짧으면 기동을 막지 않고 null을 돌려준다', () => {
    expect(createSearchClient(configOf(undefined))).toBeNull();
    expect(createSearchClient(configOf(''))).toBeNull();
    expect(createSearchClient(configOf('   '))).toBeNull();
    expect(createSearchClient(configOf('too-short-key'))).toBeNull();
    expect(createSearchClient(configOf(12345))).toBeNull();
  });

  it('충분히 긴 키면 검색 클라이언트를 만든다', () => {
    expect(createSearchClient(configOf('A'.repeat(39)))).toBeInstanceOf(HttpYoutubeSearchClient);
  });
});
