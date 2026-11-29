/**
 * CONTRACT_GAPs: none
 */
import 'reflect-metadata';
import { Injectable } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';
import { HealthController } from './health.controller';

/**
 * Growth backlog 1.5.3: the health route is hit every 10 minutes by the keep-warm worker and
 * must never touch the database (it would wake Neon). Any constructor dependency is the path
 * to a database call, so the controller must take none.
 */
function assertNoConstructorDependencies(cls: abstract new (...args: never[]) => unknown): void {
  const paramTypes = Reflect.getMetadata('design:paramtypes', cls) as unknown[] | undefined;
  if (cls.length !== 0 || (paramTypes !== undefined && paramTypes.length !== 0)) {
    throw new Error(
      `${cls.name} must not have constructor dependencies (found ${paramTypes?.length ?? cls.length})`,
    );
  }
}

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();

    controller = module.get(HealthController);
  });

  it('returns { status: "ok" }', () => {
    expect(controller.check()).toEqual({ status: 'ok' });
  });

  it('has no constructor dependencies (so it cannot reach the database)', () => {
    expect(() => assertNoConstructorDependencies(HealthController)).not.toThrow();
  });

  it('the guard throws for a class whose constructor takes a dependency', () => {
    class FakePrisma {}

    @Injectable()
    class WithDependency {
      constructor(readonly prisma: FakePrisma) {}
    }

    expect(() => assertNoConstructorDependencies(WithDependency)).toThrow(/constructor dependencies/);
  });

  it('keeps GET /health @Public()', () => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, HealthController.prototype.check)).toBe(true);
  });
});
