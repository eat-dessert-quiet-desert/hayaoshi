// Package buzz accepts presses and settles each question's single winner.
package buzz

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/events"
	"app/models"
)

var ErrOtherRoom = errors.New("buzz: participant belongs to another room")

// announceTimeout caps how long the device that pressed waits for a WebSocket server that does not answer.
// Publishing normally takes a few milliseconds.
const announceTimeout = 2 * time.Second

// State is what every screen of a room shows: the question being asked and who won it, if anyone has.
type State struct {
	QuestionNo int64
	Winner     *models.Participant
}

// Result reports whether this press became the winner, and the room's state right after it was handled.
type Result struct {
	Accepted bool
	State    State
}

// Desk lines up the presses of each room. It only orders them within this process: the winner stays
// single without it, because claiming a question is one conditional UPDATE.
type Desk struct {
	mu    sync.Mutex
	rooms map[int64]*sync.Mutex
}

func NewDesk() *Desk {
	return &Desk{rooms: map[int64]*sync.Mutex{}}
}

// Press claims question questionNo of the room for the participant. A press for another question, or for
// one that already has a winner, changes nothing and gets the current state back. The press that wins is
// announced to every screen of the room.
func (d *Desk) Press(ctx context.Context, room models.Room, participant models.Participant, questionNo int64) (Result, error) {
	if participant.RoomID != room.ID {
		return Result{}, ErrOtherRoom
	}

	result, err := d.claim(ctx, room, participant, questionNo)
	if err != nil {
		return Result{}, err
	}

	if result.Accepted {
		announce(ctx, room, result.State)
	}

	return result, nil
}

func (d *Desk) claim(ctx context.Context, room models.Room, participant models.Participant, questionNo int64) (Result, error) {
	defer d.line(room.ID)()

	claimed, err := db.Table("rooms").
		WhereEq("id", room.ID).
		WhereEq("question_no", questionNo).
		WhereNull("winner_id").
		Update(ctx, db.Values{"winner_id": participant.ID})
	if err != nil {
		return Result{}, fmt.Errorf("press: %w", err)
	}

	state, err := Current(ctx, room.ID)
	if err != nil {
		return Result{}, err
	}

	return Result{Accepted: claimed == 1, State: state}, nil
}

// Advance moves the room from question fromQuestionNo to the next one and clears the winner. It stands in
// the same line as the presses, and does nothing when the room has already left fromQuestionNo. A move to
// the next question is announced to every screen of the room.
func (d *Desk) Advance(ctx context.Context, room models.Room, fromQuestionNo int64) (State, error) {
	advanced, state, err := d.moveOn(ctx, room, fromQuestionNo)
	if err != nil {
		return State{}, err
	}

	if advanced {
		announce(ctx, room, state)
	}

	return state, nil
}

func (d *Desk) moveOn(ctx context.Context, room models.Room, fromQuestionNo int64) (bool, State, error) {
	defer d.line(room.ID)()

	advanced, err := db.Table("rooms").
		WhereEq("id", room.ID).
		WhereEq("question_no", fromQuestionNo).
		Update(ctx, db.Values{"question_no": fromQuestionNo + 1, "winner_id": nil})
	if err != nil {
		return false, State{}, fmt.Errorf("advance: %w", err)
	}

	state, err := Current(ctx, room.ID)
	if err != nil {
		return false, State{}, err
	}

	return advanced == 1, state, nil
}

// announce runs after the change is stored and outside the room's line, so a slow WebSocket server never
// holds up the next press. Announcements may therefore arrive out of order: each one carries its question
// number, and screens drop the ones older than what they show.
func announce(ctx context.Context, room models.Room, state State) {
	ctx, cancel := context.WithTimeout(ctx, announceTimeout)
	defer cancel()

	changed := events.QuestionChanged{RoomID: room.ID, QuestionNo: state.QuestionNo}
	if state.Winner != nil {
		changed.Winner = &state.Winner.Nickname
	}

	events.Announce(ctx, changed)
}

// Current reads the room's question and winner from the database, so a reloaded screen and a restarted
// process see the same thing.
func Current(ctx context.Context, roomID int64) (State, error) {
	room, err := model.Find[models.Room](ctx, roomID)
	if err != nil {
		return State{}, fmt.Errorf("current state: %w", err)
	}

	state := State{QuestionNo: room.QuestionNo}
	if room.WinnerID == nil {
		return state, nil
	}

	winner, err := model.Find[models.Participant](ctx, *room.WinnerID)
	if err != nil {
		return State{}, fmt.Errorf("current state: %w", err)
	}
	state.Winner = &winner

	return state, nil
}

// line waits for the room's turn and returns the function that ends it. Locks are kept for the life of
// the process: rooms have no end yet.
func (d *Desk) line(roomID int64) (leave func()) {
	d.mu.Lock()
	room, ok := d.rooms[roomID]
	if !ok {
		room = &sync.Mutex{}
		d.rooms[roomID] = room
	}
	d.mu.Unlock()

	room.Lock()

	return room.Unlock
}
