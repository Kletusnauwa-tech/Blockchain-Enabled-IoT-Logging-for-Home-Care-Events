import { describe, it, expect, beforeEach } from "vitest";
import { stringAsciiCV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 300;
const ERR_INVALID_DEVICE = 301;
const ERR_NOT_DEVICE_OWNER = 302;
const ERR_INVALID_EVENT_TYPE = 303;
const ERR_INVALID_DATA = 304;
const ERR_INVALID_TIMESTAMP = 305;
const ERR_EVENT_ALREADY_EXISTS = 306;
const ERR_EVENT_NOT_FOUND = 307;
const ERR_INVALID_MAX_EVENTS = 308;
const ERR_INVALID_LOG_FEE = 309;
const ERR_AUTHORITY_NOT_VERIFIED = 310;
const ERR_INVALID_PATIENT_ID = 311;
const ERR_INVALID_SEVERITY = 312;
const ERR_INVALID_CATEGORY = 313;
const ERR_MAX_EVENTS_EXCEEDED = 314;
const ERR_INVALID_UPDATE_PARAM = 315;
const ERR_INVALID_STATUS = 316;
const ERR_INVALID_LOCATION = 317;
const ERR_INVALID_METADATA = 318;
const ERR_BATCH_TOO_LARGE = 319;
const ERR_INVALID_BATCH = 320;

interface Event {
  deviceId: string;
  patientId: string;
  eventType: string;
  severity: number;
  category: string;
  timestamp: number;
  location: string;
  data: Uint8Array;
  metadata: Uint8Array;
  status: boolean;
}

interface EventUpdate {
  updateTimestamp: number;
  updater: string;
  newData: Uint8Array;
  newStatus: boolean;
}

interface Result<T, E> {
  ok: boolean;
  value: T | E;
}

class EventLoggerMock {
  state: {
    nextEventId: number;
    maxEvents: number;
    logFee: number;
    authorityContract: string | null;
    loggerStatus: boolean;
    events: Map<number, Event>;
    eventsByDevice: Map<string, number[]>;
    eventsByPatient: Map<string, number[]>;
    eventUpdates: Map<number, EventUpdate>;
  } = {
    nextEventId: 0,
    maxEvents: 100000,
    logFee: 10,
    authorityContract: null,
    loggerStatus: true,
    events: new Map(),
    eventsByDevice: new Map(),
    eventsByPatient: new Map(),
    eventUpdates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  deviceOwners: Map<string, string> = new Map();
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextEventId: 0,
      maxEvents: 100000,
      logFee: 10,
      authorityContract: null,
      loggerStatus: true,
      events: new Map(),
      eventsByDevice: new Map(),
      eventsByPatient: new Map(),
      eventUpdates: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.deviceOwners = new Map();
    this.stxTransfers = [];
  }

  setDeviceOwner(deviceId: string, owner: string) {
    this.deviceOwners.set(deviceId, owner);
  }

  getDeviceOwner(deviceId: string): Result<string, number> {
    const owner = this.deviceOwners.get(deviceId);
    if (!owner) {
      return { ok: false, value: ERR_INVALID_DEVICE };
    }
    return { ok: true, value: owner };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean, number> {
    if (contractPrincipal === this.caller) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setMaxEvents(newMax: number): Result<boolean, number> {
    if (newMax <= 0) return { ok: false, value: ERR_INVALID_MAX_EVENTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    this.state.maxEvents = newMax;
    return { ok: true, value: true };
  }

  setLogFee(newFee: number): Result<boolean, number> {
    if (newFee < 0) return { ok: false, value: ERR_INVALID_LOG_FEE };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    this.state.logFee = newFee;
    return { ok: true, value: true };
  }

  setLoggerStatus(newStatus: boolean): Result<boolean, number> {
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    this.state.loggerStatus = newStatus;
    return { ok: true, value: true };
  }

  logEvent(
    deviceId: string,
    patientId: string,
    eventType: string,
    severity: number,
    category: string,
    location: string,
    data: Uint8Array,
    metadata: Uint8Array
  ): Result<number, number> {
    if (!this.state.loggerStatus) return { ok: false, value: ERR_INVALID_STATUS };
    if (this.state.nextEventId >= this.state.maxEvents) return { ok: false, value: ERR_MAX_EVENTS_EXCEEDED };
    if (deviceId.length === 0 || deviceId.length > 64) return { ok: false, value: ERR_INVALID_DEVICE };
    if (patientId.length === 0 || patientId.length > 64) return { ok: false, value: ERR_INVALID_PATIENT_ID };
    if (eventType.length === 0 || eventType.length > 50) return { ok: false, value: ERR_INVALID_EVENT_TYPE };
    if (severity < 0 || severity > 10) return { ok: false, value: ERR_INVALID_SEVERITY };
    if (category.length === 0 || category.length > 50) return { ok: false, value: ERR_INVALID_CATEGORY };
    if (location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (data.length > 1024) return { ok: false, value: ERR_INVALID_DATA };
    if (metadata.length > 512) return { ok: false, value: ERR_INVALID_METADATA };
    const ownerResult = this.getDeviceOwner(deviceId);
    if (!ownerResult.ok) return ownerResult;
    if (ownerResult.value !== this.caller) return { ok: false, value: ERR_NOT_DEVICE_OWNER };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    this.stxTransfers.push({ amount: this.state.logFee, from: this.caller, to: this.state.authorityContract });
    const id = this.state.nextEventId;
    const event: Event = {
      deviceId,
      patientId,
      eventType,
      severity,
      category,
      timestamp: this.blockHeight,
      location,
      data,
      metadata,
      status: true,
    };
    this.state.events.set(id, event);
    const deviceEvents = this.state.eventsByDevice.get(deviceId) || [];
    if (deviceEvents.length >= 1000) return { ok: false, value: ERR_INVALID_BATCH };
    deviceEvents.push(id);
    this.state.eventsByDevice.set(deviceId, deviceEvents);
    const patientEvents = this.state.eventsByPatient.get(patientId) || [];
    if (patientEvents.length >= 1000) return { ok: false, value: ERR_INVALID_BATCH };
    patientEvents.push(id);
    this.state.eventsByPatient.set(patientId, patientEvents);
    this.state.nextEventId++;
    return { ok: true, value: id };
  }

  updateEvent(id: number, newData: Uint8Array, newStatus: boolean): Result<boolean, number> {
    const event = this.state.events.get(id);
    if (!event) return { ok: false, value: ERR_EVENT_NOT_FOUND };
    const ownerResult = this.getDeviceOwner(event.deviceId);
    if (!ownerResult.ok) return { ok: false, value: ERR_INVALID_DEVICE };
    if (ownerResult.value !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (newData.length > 1024) return { ok: false, value: ERR_INVALID_DATA };
    const updated: Event = {
      ...event,
      data: newData,
      status: newStatus,
      timestamp: this.blockHeight,
    };
    this.state.events.set(id, updated);
    this.state.eventUpdates.set(id, {
      updateTimestamp: this.blockHeight,
      updater: this.caller,
      newData,
      newStatus,
    });
    return { ok: true, value: true };
  }

  getEvent(id: number): Event | null {
    return this.state.events.get(id) || null;
  }

  getEventUpdates(id: number): EventUpdate | null {
    return this.state.eventUpdates.get(id) || null;
  }

  getEventsByDevice(deviceId: string): number[] | null {
    return this.state.eventsByDevice.get(deviceId) || null;
  }

  getEventsByPatient(patientId: string): number[] | null {
    return this.state.eventsByPatient.get(patientId) || null;
  }

  getEventCount(): Result<number, number> {
    return { ok: true, value: this.state.nextEventId };
  }

  checkEventExistence(id: number): Result<boolean, number> {
    return { ok: true, value: this.state.events.has(id) };
  }
}

describe("EventLogger", () => {
  let contract: EventLoggerMock;

  beforeEach(() => {
    contract = new EventLoggerMock();
    contract.reset();
  });

  it("logs an event successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.setDeviceOwner("device1", "ST1TEST");
    const data = new Uint8Array([1, 2, 3]);
    const metadata = new Uint8Array([4, 5]);
    const result = contract.logEvent(
      "device1",
      "patient1",
      "vital-sign",
      5,
      "monitoring",
      "home",
      data,
      metadata
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const event = contract.getEvent(0);
    expect(event?.deviceId).toBe("device1");
    expect(event?.patientId).toBe("patient1");
    expect(event?.eventType).toBe("vital-sign");
    expect(event?.severity).toBe(5);
    expect(event?.category).toBe("monitoring");
    expect(event?.location).toBe("home");
    expect(event?.data).toEqual(data);
    expect(event?.metadata).toEqual(metadata);
    expect(event?.status).toBe(true);
    expect(contract.stxTransfers).toEqual([{ amount: 10, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects log without authority contract", () => {
    contract.setDeviceOwner("device1", "ST1TEST");
    const data = new Uint8Array([1, 2, 3]);
    const metadata = new Uint8Array([4, 5]);
    const result = contract.logEvent(
      "device1",
      "patient1",
      "vital-sign",
      5,
      "monitoring",
      "home",
      data,
      metadata
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid device id", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.setDeviceOwner("device1", "ST1TEST");
    const data = new Uint8Array([1, 2, 3]);
    const metadata = new Uint8Array([4, 5]);
    const result = contract.logEvent(
      "",
      "patient1",
      "vital-sign",
      5,
      "monitoring",
      "home",
      data,
      metadata
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DEVICE);
  });

  it("rejects non-owner log attempt", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.setDeviceOwner("device1", "ST3OTHER");
    const data = new Uint8Array([1, 2, 3]);
    const metadata = new Uint8Array([4, 5]);
    const result = contract.logEvent(
      "device1",
      "patient1",
      "vital-sign",
      5,
      "monitoring",
      "home",
      data,
      metadata
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_DEVICE_OWNER);
  });

  it("updates an event successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.setDeviceOwner("device1", "ST1TEST");
    const data = new Uint8Array([1, 2, 3]);
    const metadata = new Uint8Array([4, 5]);
    contract.logEvent(
      "device1",
      "patient1",
      "vital-sign",
      5,
      "monitoring",
      "home",
      data,
      metadata
    );
    const newData = new Uint8Array([6, 7, 8]);
    const result = contract.updateEvent(0, newData, false);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const event = contract.getEvent(0);
    expect(event?.data).toEqual(newData);
    expect(event?.status).toBe(false);
    const update = contract.getEventUpdates(0);
    expect(update?.newData).toEqual(newData);
    expect(update?.newStatus).toBe(false);
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent event", () => {
    contract.setAuthorityContract("ST2TEST");
    const newData = new Uint8Array([6, 7, 8]);
    const result = contract.updateEvent(99, newData, false);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_EVENT_NOT_FOUND);
  });

  it("rejects update by non-owner", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.setDeviceOwner("device1", "ST3OTHER");
    const data = new Uint8Array([1, 2, 3]);
    const metadata = new Uint8Array([4, 5]);
    contract.caller = "ST3OTHER";
    contract.logEvent(
      "device1",
      "patient1",
      "vital-sign",
      5,
      "monitoring",
      "home",
      data,
      metadata
    );
    contract.caller = "ST1TEST";
    const newData = new Uint8Array([6, 7, 8]);
    const result = contract.updateEvent(0, newData, false);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("sets log fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setLogFee(20);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.logFee).toBe(20);
    contract.setDeviceOwner("device1", "ST1TEST");
    const data = new Uint8Array([1, 2, 3]);
    const metadata = new Uint8Array([4, 5]);
    contract.logEvent(
      "device1",
      "patient1",
      "vital-sign",
      5,
      "monitoring",
      "home",
      data,
      metadata
    );
    expect(contract.stxTransfers).toEqual([{ amount: 20, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects log fee change without authority", () => {
    const result = contract.setLogFee(20);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("returns correct event count", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.setDeviceOwner("device1", "ST1TEST");
    const data = new Uint8Array([1, 2, 3]);
    const metadata = new Uint8Array([4, 5]);
    contract.logEvent(
      "device1",
      "patient1",
      "vital-sign",
      5,
      "monitoring",
      "home",
      data,
      metadata
    );
    contract.logEvent(
      "device1",
      "patient1",
      "fall-detect",
      8,
      "alert",
      "kitchen",
      data,
      metadata
    );
    const result = contract.getEventCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks event existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.setDeviceOwner("device1", "ST1TEST");
    const data = new Uint8Array([1, 2, 3]);
    const metadata = new Uint8Array([4, 5]);
    contract.logEvent(
      "device1",
      "patient1",
      "vital-sign",
      5,
      "monitoring",
      "home",
      data,
      metadata
    );
    const result = contract.checkEventExistence(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkEventExistence(99);
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("parses event parameters with Clarity types", () => {
    const deviceId = stringAsciiCV("device1");
    const severity = uintCV(5);
    expect(deviceId.value).toBe("device1");
    expect(severity.value).toEqual(BigInt(5));
  });

  it("rejects log with max events exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxEvents = 1;
    contract.setDeviceOwner("device1", "ST1TEST");
    const data = new Uint8Array([1, 2, 3]);
    const metadata = new Uint8Array([4, 5]);
    contract.logEvent(
      "device1",
      "patient1",
      "vital-sign",
      5,
      "monitoring",
      "home",
      data,
      metadata
    );
    const result = contract.logEvent(
      "device1",
      "patient1",
      "fall-detect",
      8,
      "alert",
      "kitchen",
      data,
      metadata
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_EVENTS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    contract.caller = "STINVALID";
    const result = contract.setAuthorityContract("STINVALID");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });
});