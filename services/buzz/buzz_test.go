package buzz

import (
	"runtime"
	"sync"
	"sync/atomic"
	"testing"
)

func TestARoomsLineHoldsItsOwnPressesAndNoOtherRooms(t *testing.T) {
	desk := NewDesk()

	leave := desk.line(1)
	if desk.rooms[1].TryLock() {
		t.Fatal("a second press of room 1 got in while the first was being handled")
	}

	desk.line(2)()

	leave()
	if _, exists := desk.rooms[1]; exists {
		t.Fatal("room 1 stayed closed after its press was handled")
	}
}

func TestIdleRoomLinesAreReleased(t *testing.T) {
	desk := NewDesk()
	for id := range int64(100) {
		desk.line(id)()
	}
	if len(desk.rooms) != 0 {
		t.Fatalf("%d idle locks", len(desk.rooms))
	}
}

func TestWaitersUseOneLockUntilTheRoomIsIdle(t *testing.T) {
	desk := NewDesk()
	var entered atomic.Int32
	var overlap atomic.Bool
	var group sync.WaitGroup
	start := make(chan struct{})
	for range 32 {
		group.Go(func() {
			<-start
			for range 50 {
				leave := desk.line(1)
				if entered.Add(1) != 1 {
					overlap.Store(true)
				}
				runtime.Gosched()
				entered.Add(-1)
				leave()
			}
		})
	}
	close(start)
	group.Wait()
	if overlap.Load() || len(desk.rooms) != 0 {
		t.Fatal("overlapping turns or retained idle lock")
	}
}
