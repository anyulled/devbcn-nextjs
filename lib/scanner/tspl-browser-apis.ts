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

export interface SerialPortHandle {
  writable: WritableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
}

export interface NavigatorPrinterApis {
  bluetooth?: { requestDevice(options: { acceptAllDevices: boolean; optionalServices: string[] }): Promise<BluetoothDeviceHandle> };
  usb?: {
    requestDevice(options: { filters: Array<{ classCode?: number }> }): Promise<UsbDeviceHandle>;
    addEventListener(type: "disconnect", listener: (event: { device: UsbDeviceHandle }) => void): void;
    removeEventListener(type: "disconnect", listener: (event: { device: UsbDeviceHandle }) => void): void;
  };
  serial?: {
    requestPort(): Promise<SerialPortHandle>;
    addEventListener(type: "disconnect", listener: (event: { target: SerialPortHandle | null }) => void): void;
    removeEventListener(type: "disconnect", listener: (event: { target: SerialPortHandle | null }) => void): void;
  };
}

export function getNavigatorPrinterApis(): NavigatorPrinterApis {
  return navigator as unknown as NavigatorPrinterApis;
}
