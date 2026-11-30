import 'reflect-metadata';
import { HttpStatus, RequestMethod } from '@nestjs/common';
import {
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  MODULE_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants.js';
import { describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../auth/public.decorator.js';
import { RevalidationModule } from '../revalidation/revalidation.module.js';
import { AppModule } from '../app.module.js';
import { TeamSetupController } from './team-setup.controller.js';
import { TeamSetupModule } from './team-setup.module.js';
import { TeamSetupService } from './team-setup.service.js';

describe('팀 세팅 컨트롤러·모듈', () => {
  it('기본 경로와 클래스 인증을 유지한다', () => {
    expect(Reflect.getMetadata(PATH_METADATA, TeamSetupController)).toBe(
      'team-setup',
    );
    expect(
      Reflect.getMetadata(IS_PUBLIC_KEY, TeamSetupController),
    ).toBeUndefined();
  });
  it.each(['preview', 'apply'] as const)(
    '%s는 인증이 필요한 POST 200이다',
    (handler) => {
      const method = TeamSetupController.prototype[handler];
      expect(Reflect.getMetadata(PATH_METADATA, method)).toBe(handler);
      expect(Reflect.getMetadata(METHOD_METADATA, method)).toBe(
        RequestMethod.POST,
      );
      expect(Reflect.getMetadata(HTTP_CODE_METADATA, method)).toBe(
        HttpStatus.OK,
      );
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, method)).toBeUndefined();
    },
  );
  it('DTO와 응답을 그대로 위임한다', async () => {
    const previewResult = { hasChanges: true };
    const applyResult = { revalidated: false };
    const service = {
      preview: vi.fn().mockResolvedValue(previewResult),
      apply: vi.fn().mockResolvedValue(applyResult),
    };
    const controller = new TeamSetupController(
      service as unknown as TeamSetupService,
    );
    const dto = {
      days: [{ teams: [{ teamName: '테스트 팀', slotCount: 4, songs: [] }] }],
    };
    const applyDto = {
      ...dto,
      expectedDeleteTeamIds: [],
      expectedDeleteSongIds: [],
    };
    expect(await controller.preview(dto)).toBe(previewResult);
    expect(await controller.apply(applyDto)).toBe(applyResult);
    expect(service.preview.mock.calls[0][0]).toBe(dto);
    expect(service.apply.mock.calls[0][0]).toBe(applyDto);
  });
  it('재검증 의존성과 앱 등록이 연결된다', () => {
    expect(
      Reflect.getMetadata(MODULE_METADATA.IMPORTS, TeamSetupModule),
    ).toEqual([RevalidationModule]);
    expect(
      Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, TeamSetupModule),
    ).toEqual([TeamSetupController]);
    expect(
      Reflect.getMetadata(MODULE_METADATA.PROVIDERS, TeamSetupModule),
    ).toEqual([TeamSetupService]);
    expect(Reflect.getMetadata(MODULE_METADATA.IMPORTS, AppModule)).toContain(
      TeamSetupModule,
    );
  });
});
