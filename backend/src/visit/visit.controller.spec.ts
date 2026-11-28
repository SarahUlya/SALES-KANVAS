
import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { VisitController } from './visit.controller';
import { VisitService } from './visit.service';

describe('VisitController', () => {
  let controller: VisitController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
    updateStatus: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      updateStatus: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [VisitController],
      providers: [
        {
          provide: VisitService,
          useValue: service,
        },
      ],
    }).compile();

    controller = module.get<VisitController>(VisitController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should require visit:write for create', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      VisitController.prototype.create,
    );
    expect(permissions).toContain('visit:write');
  });

  it('should require visit:read for findAll', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      VisitController.prototype.findAll,
    );
    expect(permissions).toContain('visit:read');
  });

  it('should require visit:read for findOne', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      VisitController.prototype.findOne,
    );
    expect(permissions).toContain('visit:read');
  });

  it('should require visit:write for updateStatus', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      VisitController.prototype.updateStatus,
    );
    expect(permissions).toContain('visit:write');
  });

  it('should delegate create to service with user and request data', async () => {
    const dto = {} as any;
    const user = { id_user: 7 } as any;
    const ip = '127.0.0.1';
    const idempotencyKey = 'visit-test-1';
    const result = { id_visit: 1 };

    service.create.mockResolvedValue(result);

    await expect(
      controller.create(dto, user, ip, idempotencyKey),
    ).resolves.toBe(result);

    expect(service.create).toHaveBeenCalledWith(
      dto,
      user.id_user,
      ip,
      idempotencyKey,
    );
  });

  it('should delegate findAll to service', async () => {
    const query = {} as any;
    const result: any[] = [];
    service.findAll.mockResolvedValue(result);

    await expect(controller.findAll(query)).resolves.toBe(result);
    expect(service.findAll).toHaveBeenCalledWith(query);
  });

  it('should delegate findOne to service', async () => {
    const result = { id_visit: 1 };
    service.findOne.mockResolvedValue(result);

    await expect(controller.findOne(1)).resolves.toBe(result);
    expect(service.findOne).toHaveBeenCalledWith(1);
  });

  it('should delegate updateStatus to service', async () => {
    const dto = {} as any;
    const result = { id_visit: 1 };
    service.updateStatus.mockResolvedValue(result);

    await expect(controller.updateStatus(1, dto)).resolves.toBe(result);
    expect(service.updateStatus).toHaveBeenCalledWith(1, dto);
  });

  it('should reject an invalid idempotency key', () => {
    expect(() =>
      controller.create(
        {} as any,
        { id_user: 7 } as any,
        '127.0.0.1',
        'invalid key!',
      ),
    ).toThrow('Invalid Idempotency-Key');

    expect(service.create).not.toHaveBeenCalled();
  });
});
