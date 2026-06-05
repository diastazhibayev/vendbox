/**
 * Device service - MQTT communication stubs.
 * Implement after confirming topics with the vending machine manufacturer.
 */

export async function sendDispenseCommand(macAddress: string, slotNumber: number): Promise<void> {
  // MQTT stub - implement after confirming topics with manufacturer
  const command = { paramCode: `L${slotNumber}`, paramValue: 'on', paramTime: 900 }
  console.log(`[MQTT-STUB] Topic: device/${macAddress}/command | Payload: ${JSON.stringify(command)}`)
}
