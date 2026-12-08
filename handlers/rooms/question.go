package rooms

import (
	"context"

	"go.laravel.com/inertia"

	"app/events"
	"app/models"
)

// QuestionProps uses the same room snapshot for the number and winner on both screens.
// Only a request for the winner needs the participant lookup.
func QuestionProps(room models.Room, props inertia.Props) inertia.Props {
	props["roomChannel"] = events.RoomChannel(room.ID).Name()
	changed := events.QuestionChanged{RoomID: room.ID}
	props[events.QuestionNumberProp] = inertia.Live(room.QuestionNo, changed)
	props[events.WinnerProp] = inertia.Lazy(func(ctx context.Context) (*string, error) {
		if room.WinnerID == nil {
			return nil, nil
		}
		player, err := models.FindParticipantInRoom(ctx, room, *room.WinnerID)
		if err != nil {
			return nil, err
		}
		return &player.Nickname, nil
	}).Live(changed)
	return props
}
