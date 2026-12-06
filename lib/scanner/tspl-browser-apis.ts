export interface BluetoothGattCharacteristic {
  uuid: string;
  properties: { write: boolean; writeWithoutResponse: boolean };
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValue?: (value: BufferSource) => Promise<void>;
}

export interface BluetoothGattService {
  uuid: string;
  getCharacteristics(): Promise<BluetoothGattCharacteristic[]>;
}

export interface BluetoothGattServer {
  connected: boolean;
  connect(): Promise<BluetoothGattServer>;
  disconnect(): void;
  getPrimaryServices(): Promise<BluetoothGattService[]>;
}

export interface BluetoothDeviceHandle {
  name?: string;
  gatt?: BluetoothGattServer;
  addEventListener(type: "gattserverdisconnected", listener: () => void): void;
  removeEventListener(type: "gattserverdisconnected", listener: () => void): void;
}

export interface UsbEndpointHandle {
  endpointNumber: number;
  direction: "in" | "out";
  type: "bulk" | "interrupt" | "isochronous";
}

export interface UsbConfigurationHandle {
  interfaces: Array<{
    interfaceNumber: number;
    alternates: Array<{ interfaceClass: number; endpoints: UsbEndpointHandle[] }>;
  }>;
}

export interface UsbDeviceHandle {
  productName?: string;
  opened: boolean;
  configuration: UsbConfigurationHandle | null;
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  transferOut(endpointNumber: number, data: BufferSource): Promise<{ status: "ok" | "stall" | "babble" }>;
}

type BluetoothPrinterRequestOptions = { optionalServices: string[] } & ({ filters: { namePrefix: string }[] } | { acceptAllDevices: true });

export interface NavigatorPrinterApis {
  bluetooth?: { requestDevice(options: BluetoothPrinterRequestOptions): Promise<BluetoothDeviceHandle> };
  usb?: {
    requestDevice(options: { filters: Array<{ classCode?: number }> }): Promise<UsbDeviceHandle>;
    addEventListener(type: "disconnect", listener: (event: { device: UsbDeviceHandle }) => void): void;
    removeEventListener(type: "disconnect", listener: (event: { device: UsbDeviceHandle }) => void): void;
  };
}

export function getNavigatorPrinterApis(): NavigatorPrinterApis {
  return navigator as unknown as NavigatorPrinterApis;
}

const KNOWN_BLE_SERVICE_UUIDS = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "0000ae30-0000-1000-8000-00805f9b34fb",
  "0000fee7-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
] as const;

function buildOptionalBleServices(customService: string | undefined): string[] {
  if (customService) {
    return [customService, ...KNOWN_BLE_SERVICE_UUIDS.filter((uuid) => uuid !== customService)];
  }
  return [...KNOWN_BLE_SERVICE_UUIDS];
}

async function requestBluetoothPrinter(): Promise<BluetoothDeviceHandle> {
  const bluetooth = getNavigatorPrinterApis().bluetooth;
  if (!bluetooth) {
    throw new Error("Open the scanner in Chrome on Android or desktop to connect over Bluetooth.");
  }

  const customService = process.env.NEXT_PUBLIC_PRINTER_BLE_SERVICE_UUID?.trim().toLowerCase();
  const customCharacteristic = process.env.NEXT_PUBLIC_PRINTER_BLE_CHAR_UUID?.trim();
  const optionalServices = buildOptionalBleServices(customService);
  const options =
    customService || customCharacteristic
      ? ({ acceptAllDevices: true, optionalServices } as const)
      : { filters: [{ namePrefix: "ITPP130B" }, { namePrefix: "P130B" }], optionalServices };

  try {
    return await bluetooth.requestDevice(options);
  } catch (error) {
    if (error instanceof DOMException && (error.name === "NotSupportedError" || error.name === "SecurityError")) {
      throw new Error("This browser could not open the Bluetooth picker. Open DevBcn in Chrome on Android or desktop, then choose the printer in Chrome.", {
        cause: error,
      });
    }
    if (error instanceof DOMException && error.name === "NotFoundError") {
      throw new Error(
        "No printer selected. Turn on the printer, close MUNBYN Print if it is connected, and select the MUNBYN printer in the browser’s Bluetooth picker. On a Mac, choose the entry ending in -LE.",
        {
          cause: error,
        }
      );
    }
    throw error;
  }
}

function bluetoothSelectionError(deviceName: string | undefined): string {
  if (deviceName && /^ITPP130B-[0-9a-f]{4}$/i.test(deviceName)) {
    return `${deviceName} is the printer’s Bluetooth Classic entry. Choose ${deviceName}-LE in the Bluetooth picker.`;
  }
  const selectedDevice = deviceName ?? "The selected device";
  return `${selectedDevice} could not connect over Bluetooth Low Energy. Try the printer entry ending in -LE in desktop Chrome.`;
}

export async function connectBluetoothPrinter(): Promise<{ device: BluetoothDeviceHandle; server: BluetoothGattServer }> {
  const device = await requestBluetoothPrinter();
  if (!device.gatt) {
    throw new Error(bluetoothSelectionError(device.name));
  }
  const server = await device.gatt.connect().catch((error: unknown) => {
    if (error instanceof DOMException && error.name === "NetworkError" && error.message === "Unsupported device.") {
      throw new Error(bluetoothSelectionError(device.name), { cause: error });
    }
    throw error;
  });
  return { device, server };
}
