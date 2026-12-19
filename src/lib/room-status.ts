import type { MaintenanceNote, RoomRecord, TenantRecord } from "@/types/kosly";

export function deriveRoomStatuses(
  rooms: RoomRecord[],
  tenants: TenantRecord[],
  maintenanceNotes: MaintenanceNote[]
): RoomRecord[] {
  const occupiedRoomIds = new Set(
    tenants.filter((tenant) => !tenant.tglKeluar).map((tenant) => tenant.roomId)
  );
  const maintenanceRoomIds = new Set(
    maintenanceNotes
      .filter((note) => note.roomId && note.status !== "selesai")
      .map((note) => note.roomId as string)
  );

  return rooms.map((room) => ({
    ...room,
    status: maintenanceRoomIds.has(room.id)
      ? "perawatan"
      : occupiedRoomIds.has(room.id)
        ? "terisi"
        : "kosong",
  }));
}
