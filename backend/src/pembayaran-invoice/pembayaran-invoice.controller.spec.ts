
import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { PembayaranInvoiceController } from './pembayaran-invoice.controller';
import { PembayaranInvoiceService } from './pembayaran-invoice.service';

describe('PembayaranInvoiceController', () => {
  let controller: PembayaranInvoiceController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PembayaranInvoiceController],
      providers: [
        {
          provide: PembayaranInvoiceService,
          useValue: service,
        },
      ],
    }).compile();

    controller = module.get<PembayaranInvoiceController>(
      PembayaranInvoiceController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should require pembayaran-invoice:write for create', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      PembayaranInvoiceController.prototype.create,
    );
    expect(permissions).toContain('pembayaran-invoice:write');
  });

  it('should require pembayaran-invoice:read for findAll', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      PembayaranInvoiceController.prototype.findAll,
    );
    expect(permissions).toContain('pembayaran-invoice:read');
  });

  it('should require pembayaran-invoice:read for findOne', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      PembayaranInvoiceController.prototype.findOne,
    );
    expect(permissions).toContain('pembayaran-invoice:read');
  });

  it('should require pembayaran-invoice:write for update', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      PembayaranInvoiceController.prototype.update,
    );
    expect(permissions).toContain('pembayaran-invoice:write');
  });

  it('should require pembayaran-invoice:write for remove', () => {
    const permissions = Reflect.getMetadata(
      'permissions',
      PembayaranInvoiceController.prototype.remove,
    );
    expect(permissions).toContain('pembayaran-invoice:write');
  });

  it('should delegate create and pass the idempotency key to service', () => {
    const dto = {} as any;
    const result = { id: 1 };
    service.create.mockReturnValue(result);

    expect(controller.create(dto, 'payment-request-1')).toBe(result);
    expect(service.create).toHaveBeenCalledWith(dto, 'payment-request-1');
  });

  it.each([undefined, 'invalid key!'])(
    'should reject an invalid idempotency key: %s',
    (idempotencyKey) => {
      expect(() => controller.create({} as any, idempotencyKey)).toThrow(
        'Invalid Idempotency-Key',
      );
      expect(service.create).not.toHaveBeenCalled();
    },
  );

  it('should delegate findAll to service', () => {
    const result = [{ id: 1 }];
    service.findAll.mockReturnValue(result);

    expect(controller.findAll()).toBe(result);
    expect(service.findAll).toHaveBeenCalledTimes(1);
  });

  it('should delegate findOne to service', () => {
    const result = { id: 1 };
    service.findOne.mockReturnValue(result);

    expect(controller.findOne(1)).toBe(result);
    expect(service.findOne).toHaveBeenCalledWith(1);
  });

  it('should delegate update to service', () => {
    const dto = {} as any;
    const result = { id: 1 };
    service.update.mockReturnValue(result);

    expect(controller.update(1, dto)).toBe(result);
    expect(service.update).toHaveBeenCalledWith(1, dto);
  });

  it('should delegate remove to service', () => {
    const result = { id: 1 };
    service.remove.mockReturnValue(result);

    expect(controller.remove(1)).toBe(result);
    expect(service.remove).toHaveBeenCalledWith(1);
  });
});
