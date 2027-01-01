import { inServiceArea } from "@/lib/service-area";

describe("inServiceArea", () => {
  it("accepts places in Ghana", () => {
    expect(inServiceArea({ latitude: 6.6745, longitude: -1.5716 })).toBe(true); // KNUST, Kumasi
    expect(inServiceArea({ latitude: 5.6037, longitude: -0.187 })).toBe(true); // Accra
    expect(inServiceArea({ latitude: 9.4034, longitude: -0.8424 })).toBe(true); // Tamale
  });

  it("rejects places outside Ghana", () => {
    expect(inServiceArea({ latitude: 6.5244, longitude: 3.3792 })).toBe(false); // Lagos
    expect(inServiceArea({ latitude: 51.5072, longitude: -0.1276 })).toBe(false); // London
  });
});
