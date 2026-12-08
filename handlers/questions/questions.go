// Package questions moves a room to its next question. Only the host link reaches it.
package questions

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
	"app/services"
)

// Next carries the question the host's screen was showing, so a second send for the same question (a
// double submit, another tab, a request that arrives late) cannot move the room twice.
type Next struct {
	QuestionNo int64 `json:"question_no"`
}

func (f *Next) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.QuestionNo, rule.Required, rule.Min(1)),
	)
}

// Store is authorized by the host token in the URL and nothing else: the session of a device that opened
// the host link only lets it listen to the room. Whether or not the room moved, the answer is the host's
// screen, which reads the room's current question.
func Store(r *web.Request) *web.Response {
	token := r.PathValue("token")

	room, err := models.FindRoomByHostToken(r, token)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[Next]()
	if err != nil {
		return web.Fail(err)
	}

	if _, err := services.From(r).Buzz.Advance(r, room, form.QuestionNo); err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("rooms.show", "token", token)
}
