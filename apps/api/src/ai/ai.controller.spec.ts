import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { pipeTextStreamToResponse, toTextStream } from 'ai';
import type { Response } from 'express';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';

jest.mock('ai', () => ({
  toTextStream: jest.fn(() => 'text-stream'),
  pipeTextStreamToResponse: jest.fn(async () => {}),
}));

describe('AiController', () => {
  let controller: AiController;
  const describeCoin = jest.fn();
  const res = {} as Response;

  beforeEach(async () => {
    describeCoin.mockReset();
    jest.mocked(pipeTextStreamToResponse).mockClear();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AiController],
      providers: [{ provide: AiService, useValue: { describeCoin } }],
    }).compile();
    controller = module.get(AiController);
  });

  it('pipes the text stream to the response', async () => {
    describeCoin.mockResolvedValue({ stream: 'model-stream' });
    await controller.describe('coin-1', res);
    expect(describeCoin).toHaveBeenCalledWith('coin-1');
    expect(toTextStream).toHaveBeenCalledWith({ stream: 'model-stream' });
    expect(pipeTextStreamToResponse).toHaveBeenCalledWith({ response: res, stream: 'text-stream' });
  });

  it('lets a 404 through without writing to the response', async () => {
    describeCoin.mockRejectedValue(new NotFoundException());
    await expect(controller.describe('coin-1', res)).rejects.toBeInstanceOf(NotFoundException);
    expect(pipeTextStreamToResponse).not.toHaveBeenCalled();
  });
});
