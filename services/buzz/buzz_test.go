package buzz

import "testing"

func TestARoomsLineHoldsItsOwnPressesAndNoOtherRooms(t *testing.T) {
	desk := NewDesk()

	leave := desk.line(1)
	if desk.rooms[1].TryLock() {
		t.Fatal("a second press of room 1 got in while the first was being handled")
	}

	desk.line(2)()

	leave()
	if !desk.rooms[1].TryLock() {
		t.Fatal("room 1 stayed closed after its press was handled")
	}
}
