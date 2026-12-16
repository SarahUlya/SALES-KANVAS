import { Test, TestingModule } from '@nestjs/testing';
import { InvoiceController } from './invoice.controller';
import { InvoiceService } from './invoice.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';

describe('InvoiceController', () => {
  let controller: InvoiceController;
  let invoiceService: {
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
  };

  beforeEach(async () => {
    invoiceService = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
    };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [InvoiceController],
      providers: [
        {
          provide: InvoiceService,
          useValue: invoiceService,
        },
      ],
    }).compile();

    controller = module.get<InvoiceController>(InvoiceController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('does not expose invoice edit or delete handlers', () => {
    expect(Reflect.get(controller, 'update')).toBeUndefined();
    expect(Reflect.get(controller, 'remove')).toBeUndefined();
  });

  it('passes the required idempotency key to the service', () => {
    const dto = {} as CreateInvoiceDto;

    controller.create(dto, 'invoice-request-1');

    expect(invoiceService.create).toHaveBeenCalledWith(
      dto,
      'invoice-request-1',
    );
  });

  it('rejects a missing idempotency key', () => {
    expect(() => controller.create({} as CreateInvoiceDto)).toThrow(
      'Idempotency-Key is required',
    );
    expect(invoiceService.create).not.toHaveBeenCalled();
  });

  it('rejects an invalid idempotency key', () => {
    expect(() =>
      controller.create({} as CreateInvoiceDto, 'invalid key'),
    ).toThrow('Invalid Idempotency-Key');
    expect(invoiceService.create).not.toHaveBeenCalled();
  });
});
