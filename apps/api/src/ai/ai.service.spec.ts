import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { streamText } from 'ai';
import { AiService, coinDetails } from './ai.service';
import { PrismaService } from '../prisma/prisma.service';
import { CATALOG_COIN_SELECT } from '../catalog/catalog.service';

jest.mock('ai', () => ({ streamText: jest.fn(() => ({ stream: 'fake-stream' })) }));

describe('coinDetails', () => {
  it('writes one line per known fact and leaves out empty strings and nulls', () => {
    expect(
      coinDetails({
        name: 'Lincoln cent',
        country: 'United States',
        year: 1909,
        mintMark: 'S',
        variety: '',
        material: null,
        isKeyDate: true,
      }),
    ).toBe('name: Lincoln cent\ncountry: United States\nyear: 1909\nmintMark: S\nisKeyDate: true');
  });
});

describe('AiService', () => {
  let service: AiService;
  let env: Record<string, string | undefined>;
  const findFirst = jest.fn();

  beforeEach(async () => {
    jest.mocked(streamText).mockClear();
    findFirst.mockReset();
    env = { AI_FEATURES_ENABLED: 'true', GOOGLE_GENERATIVE_AI_API_KEY: 'test-key' };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        { provide: PrismaService, useValue: { coin: { findFirst } } },
        { provide: ConfigService, useValue: { get: (key: string) => env[key] } },
      ],
    }).compile();
    service = module.get(AiService);
  });

  it('returns 404 without touching the database or the model when the flag is off', async () => {
    env.AI_FEATURES_ENABLED = 'false';
    await expect(service.describeCoin('coin-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst).not.toHaveBeenCalled();
    expect(streamText).not.toHaveBeenCalled();
  });

  it('returns 404 when the coin is missing or not approved', async () => {
    findFirst.mockResolvedValue(null);
    await expect(service.describeCoin('coin-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'coin-1', status: 'approved' },
      select: CATALOG_COIN_SELECT,
    });
    expect(streamText).not.toHaveBeenCalled();
  });

  it('streams a description built from the coin facts only', async () => {
    findFirst.mockResolvedValue({
      id: 'coin-1',
      name: 'Lincoln cent',
      year: 1909,
      mintMark: '',
      obverseImageUrl: 'https://example.com/a.jpg',
    });
    const result = await service.describeCoin('coin-1');
    expect(result).toEqual({ stream: 'fake-stream' });
    const options = jest.mocked(streamText).mock.calls[0][0];
    expect(options.prompt).toBe('Describe this coin:\nname: Lincoln cent\nyear: 1909');
    expect(options.temperature).toBe(0);
  });
});
