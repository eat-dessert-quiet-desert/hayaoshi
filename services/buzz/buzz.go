// Package buzz accepts presses and settles each question's single winner.
package buzz

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"go.laravel.com/db"

	"app/events"
	"app/models"
)

var ErrOtherRoom = errors.New("buzz: participant belongs to another room")

const announceTimeout = 2 * time.Second

type roomLine struct {
	sync.Mutex
	users int
}

type Desk struct {
	mu    sync.Mutex
	rooms map[int64]*roomLine
}

func NewDesk() *Desk {
	return &Desk{rooms: make(map[int64]*roomLine)}
}

// Press publishes the result of the conditional write after releasing the room's lock.
func (d *Desk) Press(ctx context.Context, room models.Room, participant models.Participant, questionNo int64) (bool, error) {
	if participant.RoomID != room.ID {
		return false, ErrOtherRoom
	}
	accepted, err := d.claim(ctx, room.ID, participant.ID, questionNo)
	if accepted {
		announce(ctx, events.QuestionChanged{RoomID: room.ID, QuestionNo: questionNo, Winner: &participant.Nickname})
	}
	return accepted, err
}

func (d *Desk) claim(ctx context.Context, roomID, participantID, questionNo int64) (bool, error) {
	defer d.line(roomID)()
	claimed, err := db.Table("rooms").
		WhereEq("id", roomID).
		WhereEq("question_no", questionNo).
		WhereNull("winner_id").
		Update(ctx, db.Values{"winner_id": participantID})
	if err != nil {
		return false, fmt.Errorf("press: %w", err)
	}
	return claimed == 1, nil
}

func (d *Desk) Advance(ctx context.Context, room models.Room, from int64) (bool, error) {
	advanced, err := d.moveOn(ctx, room.ID, from)
	if advanced {
		announce(ctx, events.QuestionChanged{RoomID: room.ID, QuestionNo: from + 1})
	}
	return advanced, err
}

func (d *Desk) moveOn(ctx context.Context, roomID, from int64) (bool, error) {
	defer d.line(roomID)()
	advanced, err := db.Table("rooms").
		WhereEq("id", roomID).
		WhereEq("question_no", from).
		Update(ctx, db.Values{"question_no": from + 1, "winner_id": nil})
	if err != nil {
		return false, fmt.Errorf("advance: %w", err)
	}
	return advanced == 1, nil
}

func announce(ctx context.Context, change events.QuestionChanged) {
	ctx, cancel := context.WithTimeout(ctx, announceTimeout)
	defer cancel()
	events.Announce(ctx, change)
}

func (d *Desk) line(roomID int64) func() {
	d.mu.Lock()
	room := d.rooms[roomID]
	if room == nil {
		room = &roomLine{}
		d.rooms[roomID] = room
	}
	room.users++ // Includes waiters, so they always acquire the same lock.
	d.mu.Unlock()
	room.Lock()
	return func() {
		room.Unlock()
		d.mu.Lock()
		room.users--
		if room.users == 0 {
			delete(d.rooms, roomID)
		}
		d.mu.Unlock()
	}
}
