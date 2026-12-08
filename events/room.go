// Package events holds what is broadcast to the screens of a room.
package events

import (
	"context"
	"fmt"
	"log/slog"

	"go.laravel.com/broadcast"
	"go.laravel.com/event"
)

const (
	QuestionNumberProp = "questionNo"
	WinnerProp         = "winner"
)

// QuestionChanged tells every screen of a room which question is being asked and who won it, if anyone
// has. Screens keep the newest question they have seen, so it always carries the question number.
type QuestionChanged struct {
	RoomID     int64   `json:"-"`
	QuestionNo int64   `json:"question_no"`
	Winner     *string `json:"winner"`
}

func (e QuestionChanged) BroadcastOn() []broadcast.Channel {
	return []broadcast.Channel{RoomChannel(e.RoomID)}
}

// BroadcastProps hands the screens their new props, so nobody asks the server again to see the winner.
func (e QuestionChanged) BroadcastProps() any {
	return map[string]any{QuestionNumberProp: e.QuestionNo, WinnerProp: e.Winner}
}

// BroadcastNow skips the queue: an idle worker looks for jobs only every few seconds, and the winner has
// to reach the room the moment it is decided.
func (QuestionChanged) BroadcastNow() bool {
	return true
}

// ParticipantJoined makes the host's screen read the list of participants again.
type ParticipantJoined struct {
	RoomID   int64  `json:"-"`
	Nickname string `json:"nickname"`
}

func (e ParticipantJoined) BroadcastOn() []broadcast.Channel {
	return []broadcast.Channel{RoomChannel(e.RoomID)}
}

// RoomChannel is the one channel of a room. It is private: routes/channels.go lets in only the room's
// participants and its host.
func RoomChannel(roomID int64) broadcast.Channel {
	return broadcast.Private(fmt.Sprintf("rooms.%d", roomID))
}

// Announce broadcasts e. A failure is logged and not returned: what happened is already stored, and every
// screen reads it again when it reloads or reconnects.
func Announce(ctx context.Context, e broadcast.Event) {
	if err := event.Dispatch(ctx, e); err != nil {
		slog.ErrorContext(ctx, "broadcast failed", "event", broadcast.EventName(e), "error", err)
	}
}
