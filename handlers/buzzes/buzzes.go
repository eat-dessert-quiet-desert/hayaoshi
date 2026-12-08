package buzzes

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/handlers/participants"
	"app/services"
)

// Press carries only the question the pressing screen was showing. The device's clock is never sent or
// read: the order is the order in which the server took the presses.
type Press struct {
	QuestionNo int64 `json:"question_no"`
}

func (f *Press) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.QuestionNo, rule.Required, rule.Min(1)),
	)
}

// Store answers every press, won or not, by sending the device back to its screen, which reads the
// room's current question and winner.
func Store(r *web.Request) *web.Response {
	room, participant, joined, err := participants.Current(r)
	if err != nil {
		return web.Fail(err)
	}
	if !joined {
		return web.RedirectRoute("participants.create", "code", room.JoinCode)
	}

	form, err := r.Validate[Press]()
	if err != nil {
		return web.Fail(err)
	}

	if _, err := services.From(r).Buzz.Press(r, room, participant, form.QuestionNo); err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("participants.show", "code", room.JoinCode)
}
