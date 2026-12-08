package models

import (
	"context"
	"errors"
	"fmt"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"
)

const NicknameMaxLength = 12

var ErrNicknameTaken = errors.New("nickname is taken in this room")

type Participant struct {
	ID        int64     `json:"id"`
	RoomID    int64     `json:"room_id"`
	Nickname  string    `json:"nickname"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

func JoinRoom(ctx context.Context, room Room, nickname string) (Participant, error) {
	participant := Participant{RoomID: room.ID, Nickname: nickname}

	err := model.Create(ctx, &participant)
	if db.IsUniqueViolation(err) {
		return Participant{}, ErrNicknameTaken
	}
	if err != nil {
		return Participant{}, fmt.Errorf("join room: %w", err)
	}

	return participant, nil
}

func FindParticipantInRoom(ctx context.Context, room Room, id int64) (Participant, error) {
	return model.Query[Participant]().WhereEq("room_id", room.ID).WhereEq("id", id).First(ctx)
}

func (r Room) Nicknames(ctx context.Context) ([]string, error) {
	return model.Query[Participant]().WhereEq("room_id", r.ID).OrderBy("id").Pluck[string](ctx, "nickname")
}
